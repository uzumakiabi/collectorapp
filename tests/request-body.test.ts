import { describe, expect, it } from 'vitest';
import { readJsonWithLimit } from '@/lib/request-body';

function jsonRequest(body: string, headers: Record<string, string> = {}): Request {
  return new Request('http://localhost/api/items', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body,
  });
}

describe('readJsonWithLimit', () => {
  it('parses a valid body', async () => {
    const result = await readJsonWithLimit(jsonRequest('{"name":"Watch"}'));
    expect(result).toEqual({ ok: true, data: { name: 'Watch' } });
  });

  it('rejects an oversized declared content-length with 413', async () => {
    const result = await readJsonWithLimit(
      jsonRequest('{}', { 'content-length': String(50 * 1024 * 1024) }),
      1024
    );
    expect(result).toEqual({ ok: false, status: 413, error: 'Request body too large' });
  });

  it('rejects an oversized actual body with 413', async () => {
    const big = JSON.stringify({ blob: 'x'.repeat(2048) });
    const result = await readJsonWithLimit(jsonRequest(big), 1024);
    expect(result).toEqual({ ok: false, status: 413, error: 'Request body too large' });
  });

  it('rejects malformed JSON with 400', async () => {
    const result = await readJsonWithLimit(jsonRequest('{not json'));
    expect(result).toEqual({ ok: false, status: 400, error: 'Invalid JSON body' });
  });

  it('treats an empty body as an empty object', async () => {
    const result = await readJsonWithLimit(jsonRequest(''));
    expect(result).toEqual({ ok: true, data: {} });
  });
});
