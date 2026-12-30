export const dynamic = "force-dynamic";

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { buildCategoryBreakdown, round2 } from '@/lib/dashboard';

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const userId = session.user.id;

    const [totals, gainRows, recentAdditions, mostValuable, categoryTotals, valueOverTime] = await Promise.all([
      prisma.item.aggregate({
        where: { userId },
        _count: { _all: true },
        _sum: { price: true, purchasePrice: true },
      }),

      prisma.$queryRaw<Array<{ gain: number | null }>>`
        SELECT COALESCE(SUM("price" - "purchasePrice"), 0)::float8 AS gain
        FROM "Item"
        WHERE "userId" = ${userId} AND "price" IS NOT NULL AND "purchasePrice" IS NOT NULL
      `,

      prisma.item.findMany({
        where: { userId },
        select: { id: true, name: true, price: true, createdAt: true, category: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),

      prisma.item.findMany({
        where: { userId, price: { not: null } },
        select: { id: true, name: true, price: true, category: { select: { name: true } } },
        orderBy: { price: 'desc' },
        take: 5,
      }),

      prisma.$queryRaw<Array<{ name: string; value: number; count: number }>>`
        SELECT COALESCE(c."name", 'Uncategorized') AS name,
               COALESCE(SUM(i."price"), 0)::float8 AS value,
               COUNT(i."id")::int AS count
        FROM "Item" i
        LEFT JOIN "Category" c ON c."id" = i."categoryId"
        WHERE i."userId" = ${userId}
        GROUP BY COALESCE(c."name", 'Uncategorized')
        ORDER BY value DESC
      `,

      prisma.$queryRaw<Array<{ month: string; value: number }>>`
        WITH events AS (
          SELECT ph."itemId", ph."price", ph."recordedAt"
          FROM "PriceHistory" ph
          JOIN "Item" i ON i."id" = ph."itemId"
          WHERE i."userId" = ${userId}
          UNION ALL
          SELECT i."id", i."price", i."createdAt"
          FROM "Item" i
          WHERE i."userId" = ${userId}
            AND i."price" IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM "PriceHistory" ph WHERE ph."itemId" = i."id")
        ),
        months AS (
          SELECT DISTINCT date_trunc('month', "recordedAt") AS m FROM events
        ),
        ranked AS (
          SELECT mo.m,
                 e."itemId",
                 e."price",
                 ROW_NUMBER() OVER (PARTITION BY mo.m, e."itemId" ORDER BY e."recordedAt" DESC) AS rn
          FROM months mo
          JOIN events e ON e."recordedAt" < mo.m + INTERVAL '1 month'
        )
        SELECT to_char(m, 'YYYY-MM') AS month,
               SUM("price")::float8 AS value
        FROM ranked
        WHERE rn = 1
        GROUP BY m
        ORDER BY m
      `,
    ]);

    const { valueByCategory, countByCategory } = buildCategoryBreakdown(categoryTotals);

    return NextResponse.json({
      totalItems: totals._count._all,
      totalValue: round2(totals._sum.price),
      totalCost: round2(totals._sum.purchasePrice),
      totalGain: round2(gainRows[0]?.gain),
      recentAdditions: recentAdditions.map((it) => ({
        id: it.id,
        name: it.name,
        price: it.price,
        category: it.category?.name ?? '',
        createdAt: it.createdAt,
      })),
      valueOverTime: valueOverTime.map((row) => ({ month: row.month, value: round2(row.value) })),
      valueByCategory,
      countByCategory,
      mostValuable: mostValuable.map((it) => ({
        id: it.id,
        name: it.name,
        price: it.price,
        category: it.category?.name ?? '',
      })),
    });
  } catch (error: any) {
    console.error('Dashboard error:', error);
    return NextResponse.json({ error: 'Failed to load dashboard' }, { status: 500 });
  }
}
