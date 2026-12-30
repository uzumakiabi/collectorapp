export const MAX_ITEM_BODY_BYTES = 20 * 1024 * 1024;

export type BodyResult =
  | { ok: true; data: any }
  | { ok: false; status: number; error: string };

/**
 * Reads and parses a JSON request body, rejecting anything over maxBytes with a
 * 413 before the payload is buffered into memory.
 */
export async function readJsonWithLimit(
  request: Request,
  maxBytes: number = MAX_ITEM_BODY_BYTES
): Promise<BodyResult> {
  const declared = Number(request.headers.get('content-length') ?? '');
  if (Number.isFinite(declared) && declared > maxBytes) {
    return { ok: false, status: 413, error: 'Request body too large' };
  }

  let raw: ArrayBuffer;
  try {
    raw = await request.arrayBuffer();
  } catch {
    return { ok: false, status: 400, error: 'Invalid request body' };
  }

  if (raw.byteLength > maxBytes) {
    return { ok: false, status: 413, error: 'Request body too large' };
  }

  try {
    const text = new TextDecoder().decode(raw);
    return { ok: true, data: text ? JSON.parse(text) : {} };
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON body' };
  }
}
