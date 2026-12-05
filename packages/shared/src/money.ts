/** All money is stored as integer cents to avoid floating point errors. */

export function toCents(dollars: number): number {
  if (!Number.isFinite(dollars)) throw new Error('Amount must be a number');
  return Math.round(dollars * 100);
}

export function formatCents(cents: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);
}

/** Parses user input like "$1,250.50" into cents. Returns null when it isn't a valid amount. */
export function parseDollarsToCents(input: string): number | null {
  const cleaned = input.replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return toCents(Number(cleaned));
}
