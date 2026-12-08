/**
 * Inkbits currency - single source of truth for the currency's name and
 * formatting. Renaming the currency later means editing CURRENCY here only.
 */
export const CURRENCY = {
  /** Full display name. */
  name: 'Inkbits',
  /** Short name used in tight UI (the squid mascot's ink + coding bits). */
  short: 'Ink',
  /** Singular label spoken by screen readers ("1,250 Inkbits"). */
  symbolLabel: 'Inkbit',
} as const;

/** Thousands separators: 1250 -> "1,250". */
function groupThousands(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * Formats an Inkbits amount. Full form "1,250" by default; compact form
 * "12.4K" for tight spaces (>= 10,000). Negative values keep their sign.
 */
export function formatInkbits(n: number, opts?: { compact?: boolean }): string {
  const value = Math.round(n);
  if (opts?.compact && Math.abs(value) >= 10000) {
    const k = value / 1000;
    const rounded = Math.abs(k) >= 100 ? String(Math.round(k)) : k.toFixed(1).replace(/\.0$/, '');
    return `${rounded}K`;
  }
  return groupThousands(value);
}

/** Screen-reader friendly amount, e.g. "1,250 Inkbits". */
export function inkbitsA11yLabel(n: number): string {
  return `${formatInkbits(n)} ${n === 1 ? CURRENCY.symbolLabel : CURRENCY.name}`;
}
