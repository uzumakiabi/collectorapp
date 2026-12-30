import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getServerSession, prismaMock, persistPhotos, deleteStoredPhotos, txMock } = vi.hoisted(() => {
  const txMock = {
    itemPhoto: { deleteMany: vi.fn() },
    item: { update: vi.fn() },
    priceHistory: { create: vi.fn() },
    folder: { findFirst: vi.fn() },
    folderItem: { deleteMany: vi.fn(), createMany: vi.fn() },
  };
  return {
    getServerSession: vi.fn(),
    persistPhotos: vi.fn(),
    deleteStoredPhotos: vi.fn(),
    txMock,
    prismaMock: {
      item: { findFirst: vi.fn() },
      itemPhoto: { findMany: vi.fn() },
      category: { findFirst: vi.fn() },
      folder: { findMany: vi.fn() },
      user: { findUnique: vi.fn() },
      $transaction: vi.fn(async (cb: any) => cb(txMock)),
    },
  };
});

vi.mock('next-auth', () => ({ getServerSession }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));
vi.mock('@/lib/rate-limit', () => ({
  rateLimitShared: vi.fn().mockResolvedValue(true),
  getClientIp: vi.fn().mockReturnValue('203.0.113.7'),
}));
vi.mock('@/lib/photo-processing', () => ({
  processPhoto: vi.fn(async ({ data, contentType }: { data: string; contentType?: string }) => ({
    data,
    contentType: contentType ?? 'image/jpeg',
    thumbnail: 'thumb',
  })),
}));
vi.mock('@/lib/photo-storage', () => ({
  persistPhotos,
  deleteStoredPhotos,
  getPhotoStorage: vi.fn().mockReturnValue(null),
  photoKey: vi.fn(),
}));
vi.mock('@/lib/currency', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/currency')>();
  return { ...actual, getLiveRates: vi.fn().mockResolvedValue({ USD: 1, EUR: 0.92 }) };
});

import { PUT } from '@/app/api/items/[id]/route';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

function putRequest(body: unknown) {
  return new Request('http://localhost/api/items/item-1', {
    method: 'PUT',
    body: JSON.stringify(body),
    headers: JSON_HEADERS,
  });
}

const existingItem = {
  id: 'item-1',
  name: 'Card',
  description: null,
  price: 10,
  purchasePrice: 5,
  isGift: false,
  purchaseDate: null,
  condition: null,
  categoryId: 'cat-1',
  customValues: {},
  userId: 'user-1',
};

const storedPhotos = [
  { id: 'photo-1', storageKey: 'items/item-1/photo-1-full.webp', itemId: 'item-1', order: 0 },
  { id: 'photo-2', storageKey: 'items/item-1/photo-2-full.webp', itemId: 'item-1', order: 1 },
];

beforeEach(() => {
  vi.clearAllMocks();
  getServerSession.mockResolvedValue({ user: { id: 'user-1' } });
  prismaMock.item.findFirst.mockResolvedValue(existingItem);
  prismaMock.itemPhoto.findMany.mockResolvedValue(storedPhotos);
  prismaMock.category.findFirst.mockResolvedValue({ id: 'cat-1', userId: 'user-1' });
  prismaMock.user.findUnique.mockResolvedValue({ currency: 'USD' });
  txMock.item.update.mockResolvedValue({ ...existingItem, photos: [] });
  persistPhotos.mockResolvedValue([]);
  deleteStoredPhotos.mockResolvedValue(undefined);
});

describe('PUT /api/items/[id] photos', () => {
  it('keeps existing photos that are listed in keepPhotoIds', async () => {
    const response = await PUT(
      putRequest({ name: 'Card', categoryId: 'cat-1', photos: [], keepPhotoIds: ['photo-1', 'photo-2'] }),
      { params: { id: 'item-1' } }
    );

    expect(response.status).toBe(200);
    expect(txMock.itemPhoto.deleteMany).not.toHaveBeenCalled();
    expect(deleteStoredPhotos).not.toHaveBeenCalled();
  });

  it('deletes only the photos the client dropped', async () => {
    const response = await PUT(
      putRequest({ name: 'Card', categoryId: 'cat-1', photos: [], keepPhotoIds: ['photo-1'] }),
      { params: { id: 'item-1' } }
    );

    expect(response.status).toBe(200);
    expect(txMock.itemPhoto.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['photo-2'] } } });
    expect(deleteStoredPhotos).toHaveBeenCalledWith([storedPhotos[1]]);
  });

  it('appends newly uploaded photos after the kept ones', async () => {
    persistPhotos.mockResolvedValue([
      { id: 'photo-3', data: null, thumbnail: null, storageKey: 'items/item-1/photo-3-full.webp', contentType: 'image/webp', order: 0 },
    ]);

    const response = await PUT(
      putRequest({
        name: 'Card',
        categoryId: 'cat-1',
        photos: [{ data: 'data:image/jpeg;base64,AAAA', contentType: 'image/jpeg' }],
        keepPhotoIds: ['photo-1'],
      }),
      { params: { id: 'item-1' } }
    );

    expect(response.status).toBe(200);
    const updateArgs = txMock.item.update.mock.calls[0][0];
    expect(updateArgs.data.photos.create).toEqual([
      expect.objectContaining({ id: 'photo-3', order: 2 }),
    ]);
  });

  it('rejects keeping more than three photos', async () => {
    const response = await PUT(
      putRequest({
        name: 'Card',
        categoryId: 'cat-1',
        photos: [
          { data: 'data:image/jpeg;base64,AAAA', contentType: 'image/jpeg' },
          { data: 'data:image/jpeg;base64,AAAA', contentType: 'image/jpeg' },
        ],
        keepPhotoIds: ['photo-1', 'photo-2'],
      }),
      { params: { id: 'item-1' } }
    );

    expect(response.status).toBe(400);
    expect(txMock.item.update).not.toHaveBeenCalled();
  });
});
