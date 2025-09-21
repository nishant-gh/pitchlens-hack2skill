const COMPACT_USD_FORMATTER = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
});

const normalizeCompact = (value: string) =>
  value
    .replace(/\.0(?=[^0-9])/g, '')
    .replace(/\u202f/g, ' ')
    .replace(/\u00a0/g, ' ');

export const formatCompactUsd = (value: number) =>
  normalizeCompact(COMPACT_USD_FORMATTER.format(value));
