import { todayLocalIso } from '@/utils/format';

export const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const DMY_DATE_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
export const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

export interface CalendarCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function formatYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
}

function daysInUtcMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  return day >= 1 && day <= daysInUtcMonth(year, month);
}

export function isoDateToDisplay(iso: string | null | undefined): string {
  if (!iso) return '';
  const match = iso.trim().match(ISO_DATE_RE);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidCalendarDate(year, month, day)) return '';
  return `${pad2(day)}/${pad2(month)}/${String(year).padStart(4, '0')}`;
}

export function parseDateInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const dmy = trimmed.match(DMY_DATE_RE);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    return isValidCalendarDate(year, month, day) ? formatYmd(year, month, day) : null;
  }

  const iso = trimmed.match(ISO_DATE_RE);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    return isValidCalendarDate(year, month, day) ? formatYmd(year, month, day) : null;
  }

  return null;
}

export function isWithinBounds(iso: string, min?: string, max?: string): boolean {
  if (min && ISO_DATE_RE.test(min) && iso < min) return false;
  if (max && ISO_DATE_RE.test(max) && iso > max) return false;
  return true;
}

export function isSingleCharEdit(prev: string, next: string): boolean {
  if (Math.abs(prev.length - next.length) > 1) return false;
  let i = 0;
  let j = 0;
  let diffs = 0;
  while (i < prev.length && j < next.length) {
    if (prev[i] === next[j]) {
      i += 1;
      j += 1;
    } else {
      diffs += 1;
      if (diffs > 1) return false;
      if (prev.length > next.length) i += 1;
      else if (next.length > prev.length) j += 1;
      else {
        i += 1;
        j += 1;
      }
    }
  }
  if (i < prev.length || j < next.length) diffs += 1;
  return diffs <= 1;
}

export function formatMaskedTyping(raw: string, previous: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  const deleting = raw.length < previous.length;

  if (digits.length <= 2) {
    if (digits.length === 2 && !deleting && raw.endsWith('/')) {
      return `${digits}/`;
    }
    return digits;
  }
  if (digits.length <= 4) {
    const base = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    if (digits.length === 4 && !deleting && raw.endsWith('/')) {
      return `${base}/`;
    }
    return base;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function parseYm(iso: string): { year: number; month: number } {
  const match = iso.match(ISO_DATE_RE);
  if (match) {
    return { year: Number(match[1]), month: Number(match[2]) };
  }
  const today = todayLocalIso();
  return { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) };
}

export function buildMonthGrid(year: number, month: number): CalendarCell[] {
  const firstDayDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const leadingOffset = (firstDayDow + 6) % 7; // Monday = 0 .. Sunday = 6
  const startUtcMs = Date.UTC(year, month - 1, 1 - leadingOffset);
  const cells: CalendarCell[] = [];

  for (let index = 0; index < 42; index += 1) {
    const cellDate = new Date(startUtcMs + index * 86_400_000);
    const cy = cellDate.getUTCFullYear();
    const cm = cellDate.getUTCMonth() + 1;
    const cd = cellDate.getUTCDate();
    cells.push({
      iso: formatYmd(cy, cm, cd),
      day: cd,
      inCurrentMonth: cy === year && cm === month,
    });
  }

  return cells;
}

export function shiftMonth(
  year: number,
  month: number,
  deltaMonths: number,
): { year: number; month: number } {
  const total = year * 12 + (month - 1) + deltaMonths;
  return {
    year: Math.floor(total / 12),
    month: (((total % 12) + 12) % 12) + 1,
  };
}
