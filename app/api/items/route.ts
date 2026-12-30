export const dynamic = "force-dynamic";

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { CURRENCIES, convertWithRates, getLiveRates } from '@/lib/currency';
import { validatePhotos } from '@/lib/validate-photos';
import { processPhoto } from '@/lib/photo-processing';
import { getPhotoStorage, persistPhotos, photoKey } from '@/lib/photo-storage';
import { readJsonWithLimit } from '@/lib/request-body';
import { getClientIp, rateLimitShared } from '@/lib/rate-limit';
import { nextOffset, parsePage } from '@/lib/pagination';

export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const userId = session.user.id;
    const { searchParams } = new URL(request.url);
    const categoryId = searchParams.get('categoryId');
    const folderId = searchParams.get('folderId');
    const search = searchParams.get('search');
    const sortBy = searchParams.get('sortBy') ?? 'createdAt';
    const sortDirParam = searchParams.get('sortDir') ?? 'desc';
    const sortDir = sortDirParam === 'asc' || sortDirParam === 'desc' ? sortDirParam : 'desc';
    const condition = searchParams.get('condition');
    const minPrice = parseFloat(searchParams.get('minPrice') ?? '');
    const maxPrice = parseFloat(searchParams.get('maxPrice') ?? '');
    const { offset, limit } = parsePage(searchParams.get('offset'), searchParams.get('limit'));

    const where: any = { userId };
    if (categoryId) where.categoryId = categoryId;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (condition) where.condition = condition;
    if (!Number.isNaN(minPrice) || !Number.isNaN(maxPrice)) {
      where.price = {};
      if (!Number.isNaN(minPrice)) where.price.gte = minPrice;
      if (!Number.isNaN(maxPrice)) where.price.lte = maxPrice;
    }

    let orderBy: any = { createdAt: 'desc' };
    if (sortBy === 'name') orderBy = { name: sortDir };
    else if (sortBy === 'price') orderBy = { price: sortDir };
    else orderBy = { createdAt: sortDir };

    if (folderId) {
      const folder = await prisma.folder.findFirst({ where: { id: folderId, userId } });
      if (!folder) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      where.folderItems = { some: { folderId } };
    }

    const [items, total] = await Promise.all([
      prisma.item.findMany({
        where,
        include: { photos: { orderBy: { order: 'asc' }, take: 1, select: { id: true } }, category: true },
        orderBy,
        skip: offset,
        take: limit,
      }),
      prisma.item.count({ where }),
    ]);

    return NextResponse.json({ items: items ?? [], total, nextOffset: nextOffset(offset, items.length, total) });
  } catch (error: any) {
    console.error('Get items error:', error);
    return NextResponse.json({ error: 'Failed to fetch items' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const userId = session.user.id;

    const allowed = await rateLimitShared(`items:create:${userId}:${getClientIp(request)}`, 30, 60_000);
    if (!allowed) return NextResponse.json({ error: 'Too many requests' }, { status: 429 });

    const parsed = await readJsonWithLimit(request);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    const body = parsed.data;
    const { name, description, price, purchasePrice, purchaseDate, isGift, condition, categoryId, customValues, photos, folderIds, inputCurrency } = body;

    if (!name?.trim()) return NextResponse.json({ error: 'Name required' }, { status: 400 });
    if (!categoryId) return NextResponse.json({ error: 'Category required' }, { status: 400 });
    if (inputCurrency !== undefined && inputCurrency !== null && !CURRENCIES[inputCurrency]) {
      return NextResponse.json({ error: 'Invalid currency' }, { status: 400 });
    }

    const category = await prisma.category.findFirst({ where: { id: categoryId, userId } });
    if (!category) return NextResponse.json({ error: 'Invalid category' }, { status: 400 });

    let customFolderIds: string[] = [];
    if (folderIds !== undefined) {
      if (!Array.isArray(folderIds) || folderIds.some((fId: any) => typeof fId !== 'string')) {
        return NextResponse.json({ error: 'Invalid folder' }, { status: 400 });
      }
      customFolderIds = Array.from(new Set(folderIds));
      if (customFolderIds.length > 0) {
        const folders = await prisma.folder.findMany({
          where: { id: { in: customFolderIds }, userId, folderType: 'CUSTOM' },
          select: { id: true },
        });
        if (folders.length !== customFolderIds.length) {
          return NextResponse.json({ error: 'Invalid folder' }, { status: 400 });
        }
      }
    }

    const photoError = validatePhotos(photos);
    if (photoError) return NextResponse.json({ error: photoError }, { status: 400 });

    const processedPhotos = await Promise.all(
      (photos ?? []).map((p: any) => processPhoto({ data: p.data, contentType: p.contentType }))
    );

    const itemId = crypto.randomUUID();
    const photoRows = await persistPhotos(itemId, processedPhotos);

    let purchaseDateValue: Date | null = null;
    if (purchaseDate !== undefined && purchaseDate !== null && purchaseDate !== '') {
      const parsedDate = new Date(purchaseDate);
      if (Number.isNaN(parsedDate.getTime())) {
        return NextResponse.json({ error: 'Invalid purchase date' }, { status: 400 });
      }
      purchaseDateValue = parsedDate;
    }

    const parsedPrice = price ? parseFloat(price) : null;
    const parsedPurchasePrice = isGift === true ? 0 : (purchasePrice != null && purchasePrice !== '' ? parseFloat(purchasePrice) : null);

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { currency: true } });
    const baseCurrency = user?.currency ?? 'USD';
    const rates = inputCurrency && inputCurrency !== baseCurrency ? await getLiveRates() : null;
    const convert = (value: number | null) =>
      rates && value != null ? convertWithRates(value, inputCurrency, baseCurrency, rates) : value;
    const finalPrice = convert(parsedPrice);
    const finalPurchasePrice = convert(parsedPurchasePrice);

    const item = await prisma.$transaction(async (tx) => {
      const created = await tx.item.create({
        data: {
          id: itemId,
          name: name.trim(),
          description: description ?? null,
          price: finalPrice,
          purchasePrice: finalPurchasePrice,
          isGift: isGift === true,
          purchaseDate: purchaseDateValue,
          condition: condition ?? null,
          categoryId,
          userId,
          customValues: customValues ?? {},
          photos: {
            create: photoRows.map((p) => ({
              id: p.id,
              data: p.data,
              contentType: p.contentType,
              thumbnail: p.thumbnail,
              storageKey: p.storageKey,
              order: p.order,
            })),
          },
        },
        include: { photos: true, category: true },
      });

      if (finalPrice != null) {
        await tx.priceHistory.create({ data: { price: finalPrice, itemId: created.id } });
      }

      const autoFolder = await tx.folder.findFirst({
        where: { userId, categoryId, folderType: 'CATEGORY' },
      });
      const links = [
        ...(autoFolder ? [{ folderId: autoFolder.id, itemId: created.id }] : []),
        ...customFolderIds.map((fId) => ({ folderId: fId, itemId: created.id })),
      ];
      if (links.length > 0) {
        await tx.folderItem.createMany({ data: links, skipDuplicates: true });
      }

      return created;
    });

    return NextResponse.json(item);
  } catch (error: any) {
    console.error('Create item error:', error);
    return NextResponse.json({ error: 'Failed to create item' }, { status: 500 });
  }
}
