export function normalizeCountInput(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed === '') return '';
  if (/^0+\d+$/.test(trimmed)) {
    return trimmed.replace(/^0+/, '') || '0';
  }
  return trimmed;
}

export function parseCountValue(raw: string | undefined): number | null {
  if (raw === undefined || raw.trim() === '') return null;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return Number.NaN;
  return Number(trimmed);
}
