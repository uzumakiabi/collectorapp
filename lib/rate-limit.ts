const windows = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();

  for (const [k, entry] of windows) {
    if (entry.resetAt <= now) windows.delete(k);
  }

  const current = windows.get(key);
  if (!current) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

/**
 * Shared, instance-safe limiter backed by Postgres.
 * The increment and window reset happen in one atomic statement, so concurrent
 * requests across processes cannot both slip under the limit.
 */
export async function rateLimitShared(key: string, limit: number, windowMs: number): Promise<boolean> {
  const { prisma } = await import('./prisma');
  const resetAt = new Date(Date.now() + windowMs);

  const rows = await prisma.$queryRaw<Array<{ count: number }>>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt", "updatedAt")
    VALUES (${key}, 1, ${resetAt}, NOW())
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" <= NOW() THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" <= NOW() THEN ${resetAt} ELSE "RateLimit"."resetAt" END,
      "updatedAt" = NOW()
    RETURNING "count"
  `;

  const count = rows[0]?.count ?? 1;
  return count <= limit;
}

/** Drops expired limiter rows. Safe to call opportunistically. */
export async function pruneRateLimits(): Promise<void> {
  const { prisma } = await import('./prisma');
  await prisma.$executeRaw`DELETE FROM "RateLimit" WHERE "resetAt" <= NOW()`;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return request.headers.get('x-real-ip') ?? 'unknown';
}
