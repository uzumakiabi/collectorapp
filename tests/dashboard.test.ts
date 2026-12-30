import { describe, expect, it } from 'vitest';
import { buildCategoryBreakdown, round2 } from '@/lib/dashboard';

describe('round2', () => {
  it('rounds to two decimals', () => {
    expect(round2(1.006)).toBe(1.01);
    expect(round2(2.344)).toBe(2.34);
  });

  it('treats null and undefined as zero', () => {
    expect(round2(null)).toBe(0);
    expect(round2(undefined)).toBe(0);
  });
});

describe('buildCategoryBreakdown', () => {
  const rows = [
    { name: 'Watches', value: 3450, count: 2 },
    { name: 'Coins', value: 280.5, count: 9 },
    { name: 'Sneakers', value: 585, count: 4 },
  ];

  it('sorts value descending', () => {
    const { valueByCategory } = buildCategoryBreakdown(rows);
    expect(valueByCategory.map((r) => r.name)).toEqual(['Watches', 'Sneakers', 'Coins']);
  });

  it('sorts count descending independently of value', () => {
    const { countByCategory } = buildCategoryBreakdown(rows);
    expect(countByCategory.map((r) => r.name)).toEqual(['Coins', 'Sneakers', 'Watches']);
  });

  it('rounds values to two decimals', () => {
    const { valueByCategory } = buildCategoryBreakdown([{ name: 'A', value: 1.006, count: 1 }]);
    expect(valueByCategory[0].value).toBe(1.01);
  });

  it('handles an empty result', () => {
    expect(buildCategoryBreakdown([])).toEqual({ valueByCategory: [], countByCategory: [] });
  });
});
