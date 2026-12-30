export type Page = { offset: number; limit: number };

export const DEFAULT_LIMIT = 48;
export const MAX_LIMIT = 100;

/** Clamps raw query-string values into a safe page window. */
export function parsePage(offsetRaw: string | null, limitRaw: string | null): Page {
  const parsedOffset = Number.parseInt(offsetRaw ?? '0', 10);
  const offset = Number.isNaN(parsedOffset) ? 0 : Math.max(0, parsedOffset);

  const parsedLimit = Number.parseInt(limitRaw ?? String(DEFAULT_LIMIT), 10);
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number.isNaN(parsedLimit) ? DEFAULT_LIMIT : parsedLimit));

  return { offset, limit };
}

/** Returns the next offset, or null when the last page has been reached. */
export function nextOffset(offset: number, returned: number, total: number): number | null {
  const consumed = offset + returned;
  return consumed < total ? consumed : null;
}
