import { signRequest, sha256HexOf } from './sigv4';

export type PhotoVariant = 'full' | 'thumb';

export type PhotoStorageConfig = {
  bucket: string;
  region: string;
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  forcePathStyle: boolean;
};

export interface PhotoStorage {
  readonly driver: 's3';
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<{ body: Buffer; contentType: string } | null>;
  delete(key: string): Promise<void>;
}

export function photoKey(itemId: string, photoId: string, variant: PhotoVariant): string {
  return `items/${itemId}/${photoId}-${variant}.webp`;
}

/**
 * Reads S3-compatible configuration from the environment.
 * Returns null when object storage is not configured, in which case photos
 * stay in the ItemPhoto columns.
 */
export function readStorageConfig(env: NodeJS.ProcessEnv = process.env): PhotoStorageConfig | null {
  if ((env.PHOTO_STORAGE ?? '').toLowerCase() !== 's3') return null;

  const bucket = env.S3_BUCKET?.trim();
  const accessKeyId = env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY?.trim();
  if (!bucket || !accessKeyId || !secretAccessKey) return null;

  const region = env.S3_REGION?.trim() || 'auto';
  const endpoint = env.S3_ENDPOINT?.trim() || `https://${bucket}.s3.${region}.amazonaws.com`;

  return {
    bucket,
    region,
    endpoint: endpoint.replace(/\/+$/, ''),
    accessKeyId,
    secretAccessKey,
    sessionToken: env.S3_SESSION_TOKEN?.trim() || undefined,
    forcePathStyle: (env.S3_FORCE_PATH_STYLE ?? '').toLowerCase() === 'true',
  };
}

function objectUrl(config: PhotoStorageConfig, key: string): string {
  const encodedKey = key.split('/').map(encodeURIComponent).join('/');
  if (config.forcePathStyle) return `${config.endpoint}/${config.bucket}/${encodedKey}`;
  return `${config.endpoint}/${encodedKey}`;
}

function amzDateNow(): string {
  return new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
}

export function createS3Storage(config: PhotoStorageConfig): PhotoStorage {
  const sign = (method: string, url: string, payloadHash: string, extraHeaders: Record<string, string>) =>
    signRequest({
      method,
      url,
      headers: extraHeaders,
      payloadHash,
      region: config.region,
      service: 's3',
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      sessionToken: config.sessionToken,
      amzDate: amzDateNow(),
    });

  return {
    driver: 's3',

    async put(key, body, contentType) {
      const signed = sign('PUT', objectUrl(config, key), sha256HexOf(body), {
        'content-type': contentType,
        'content-length': String(body.length),
      });
      const response = await fetch(signed.url, { method: 'PUT', headers: signed.headers, body });
      if (!response.ok) {
        throw new Error(`Photo upload failed: ${response.status} ${await response.text()}`);
      }
    },

    async get(key) {
      const signed = sign('GET', objectUrl(config, key), sha256HexOf(''), {});
      const response = await fetch(signed.url, { method: 'GET', headers: signed.headers });
      if (response.status === 404) return null;
      if (!response.ok) {
        throw new Error(`Photo download failed: ${response.status}`);
      }
      const buffer = Buffer.from(await response.arrayBuffer());
      return {
        body: buffer,
        contentType: response.headers.get('content-type') ?? 'image/webp',
      };
    },

    async delete(key) {
      const signed = sign('DELETE', objectUrl(config, key), sha256HexOf(''), {});
      const response = await fetch(signed.url, { method: 'DELETE', headers: signed.headers });
      if (!response.ok && response.status !== 404) {
        throw new Error(`Photo delete failed: ${response.status}`);
      }
    },
  };
}

let cached: PhotoStorage | null | undefined;

/** Returns the configured storage driver, or null when photos live in Postgres. */
export function getPhotoStorage(): PhotoStorage | null {
  if (cached !== undefined) return cached;
  const config = readStorageConfig();
  cached = config ? createS3Storage(config) : null;
  return cached;
}

export function resetPhotoStorageCache(): void {
  cached = undefined;
}

export type ProcessedPhoto = { data: string; contentType: string; thumbnail: string | null };

export type PhotoRow = {
  id: string;
  data: string | null;
  thumbnail: string | null;
  storageKey: string | null;
  contentType: string;
  order: number;
};

function base64Payload(dataUrl: string): Buffer {
  const comma = dataUrl.indexOf(',');
  return Buffer.from(comma === -1 ? dataUrl : dataUrl.slice(comma + 1), 'base64');
}

/**
 * Turns processed photos into ItemPhoto rows. When object storage is configured
 * the bytes are uploaded and only the key is kept in Postgres; otherwise the
 * base64 columns are used as before.
 */
export async function persistPhotos(itemId: string, processed: ProcessedPhoto[]): Promise<PhotoRow[]> {
  const storage = getPhotoStorage();
  const rows: PhotoRow[] = [];

  for (let index = 0; index < processed.length; index += 1) {
    const photo = processed[index];
    const id = crypto.randomUUID();

    if (!storage) {
      rows.push({
        id,
        data: photo.data,
        thumbnail: photo.thumbnail,
        storageKey: null,
        contentType: photo.contentType,
        order: index,
      });
      continue;
    }

    const fullKey = photoKey(itemId, id, 'full');
    await storage.put(fullKey, base64Payload(photo.data), photo.contentType);

    if (photo.thumbnail) {
      await storage.put(photoKey(itemId, id, 'thumb'), base64Payload(photo.thumbnail), 'image/webp');
    }

    rows.push({
      id,
      data: null,
      thumbnail: null,
      storageKey: fullKey,
      contentType: photo.contentType,
      order: index,
    });
  }

  return rows;
}

/** Best-effort removal of stored objects for photos that are being deleted. */
export async function deleteStoredPhotos(
  photos: Array<{ storageKey: string | null; itemId: string; id: string }>
): Promise<void> {
  const storage = getPhotoStorage();
  if (!storage) return;

  for (const photo of photos) {
    if (!photo.storageKey) continue;
    try {
      await storage.delete(photo.storageKey);
      await storage.delete(photoKey(photo.itemId, photo.id, 'thumb'));
    } catch (error) {
      console.error('Photo delete error:', error);
    }
  }
}
