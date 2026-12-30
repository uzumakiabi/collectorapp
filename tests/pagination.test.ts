import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMIT, MAX_LIMIT, nextOffset, parsePage } from '@/lib/pagination';

describe('parsePage', () => {
  it('defaults to the first page', () => {
    expect(parsePage(null, null)).toEqual({ offset: 0, limit: DEFAULT_LIMIT });
  });

  it('clamps a negative offset to zero', () => {
    expect(parsePage('-50', '10')).toEqual({ offset: 0, limit: 10 });
  });

  it('caps the limit at the maximum', () => {
    expect(parsePage('0', '5000')).toEqual({ offset: 0, limit: MAX_LIMIT });
  });

  it('floors the limit at one', () => {
    expect(parsePage('0', '0')).toEqual({ offset: 0, limit: 1 });
  });

  it('falls back to defaults for unparseable values', () => {
    expect(parsePage('abc', 'xyz')).toEqual({ offset: 0, limit: DEFAULT_LIMIT });
  });
});

describe('nextOffset', () => {
  it('advances while items remain', () => {
    expect(nextOffset(0, 48, 128)).toBe(48);
  });

  it('returns null on the final page', () => {
    expect(nextOffset(96, 32, 128)).toBeNull();
  });

  it('returns null when the page is empty', () => {
    expect(nextOffset(0, 0, 0)).toBeNull();
  });

  it('returns null when the total is exactly consumed', () => {
    expect(nextOffset(0, 48, 48)).toBeNull();
  });
});
