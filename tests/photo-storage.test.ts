import { describe, expect, it } from 'vitest';
import { photoKey, readStorageConfig } from '@/lib/photo-storage';

describe('photoKey', () => {
  it('namespaces by item and variant', () => {
    expect(photoKey('item1', 'photo1', 'full')).toBe('items/item1/photo1-full.webp');
    expect(photoKey('item1', 'photo1', 'thumb')).toBe('items/item1/photo1-thumb.webp');
  });
});

describe('readStorageConfig', () => {
  it('returns null when storage is not enabled', () => {
    expect(readStorageConfig({} as unknown as NodeJS.ProcessEnv)).toBeNull();
  });

  it('returns null when required credentials are missing', () => {
    expect(
      readStorageConfig({ PHOTO_STORAGE: 's3', S3_BUCKET: 'bucket' } as unknown as NodeJS.ProcessEnv)
    ).toBeNull();
  });

  it('builds a config with the default virtual-hosted endpoint', () => {
    const config = readStorageConfig({
      PHOTO_STORAGE: 's3',
      S3_BUCKET: 'my-bucket',
      S3_REGION: 'eu-central-1',
      S3_ACCESS_KEY_ID: 'key',
      S3_SECRET_ACCESS_KEY: 'secret',
    } as unknown as NodeJS.ProcessEnv);

    expect(config).toMatchObject({
      bucket: 'my-bucket',
      region: 'eu-central-1',
      endpoint: 'https://my-bucket.s3.eu-central-1.amazonaws.com',
      forcePathStyle: false,
    });
  });

  it('honours a custom endpoint and path style for R2 and MinIO', () => {
    const config = readStorageConfig({
      PHOTO_STORAGE: 's3',
      S3_BUCKET: 'my-bucket',
      S3_ENDPOINT: 'https://account.r2.cloudflarestorage.com/',
      S3_ACCESS_KEY_ID: 'key',
      S3_SECRET_ACCESS_KEY: 'secret',
      S3_FORCE_PATH_STYLE: 'true',
    } as unknown as NodeJS.ProcessEnv);

    expect(config).toMatchObject({
      endpoint: 'https://account.r2.cloudflarestorage.com',
      forcePathStyle: true,
      region: 'auto',
    });
  });
});
