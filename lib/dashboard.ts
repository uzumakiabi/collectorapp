export type CategoryTotal = { name: string; value: number; count: number };

export function round2(value: number | null | undefined): number {
  return Math.round((value ?? 0) * 100) / 100;
}

/** Splits the single grouped SQL result into the two shapes the dashboard renders. */
export function buildCategoryBreakdown(rows: CategoryTotal[]): {
  valueByCategory: Array<{ name: string; value: number }>;
  countByCategory: Array<{ name: string; count: number }>;
} {
  const valueByCategory = rows
    .map((row) => ({ name: row.name, value: round2(row.value) }))
    .sort((a, b) => b.value - a.value);

  const countByCategory = rows
    .map((row) => ({ name: row.name, count: row.count }))
    .sort((a, b) => b.count - a.count);

  return { valueByCategory, countByCategory };
}
