import { DailyPoint, MonthlyPoint } from '../../core/models/dashboard';

/**
 * Pure helpers behind the dashboard. Kept out of the component so the
 * date-window, zero-fill and percentage maths can be unit-tested without
 * Angular or a network: the API only returns buckets that actually have
 * sales, a chart of a missing day must read 0 — not skip the day.
 */

export interface DaySeriesPoint {
  /** `YYYY-MM-DD`, store-timezone day. */
  day: string;
  revenue: number;
  sales: number;
  discounts: number;
}

export interface MonthSeriesPoint {
  /** `YYYY-MM`, store-timezone month. */
  month: string;
  revenue: number;
  sales: number;
  discounts: number;
}

/** `YYYY-MM-DD` of an instant in an IANA timezone (falls back to local). */
export function dayKeyInZone(date: Date, timeZone?: string | null): string {
  const opts: Intl.DateTimeFormatOptions = { year: 'numeric', month: '2-digit', day: '2-digit' };
  try {
    return new Intl.DateTimeFormat('en-CA', { ...opts, timeZone: timeZone ?? undefined }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-CA', opts).format(date);
  }
}

/** `YYYY-MM` of an instant in an IANA timezone (falls back to local). */
export function monthKeyInZone(date: Date, timeZone?: string | null): string {
  const opts: Intl.DateTimeFormatOptions = { year: 'numeric', month: '2-digit', timeZone: timeZone ?? undefined };
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', opts).formatToParts(date);
  } catch {
    parts = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: '2-digit' }).formatToParts(date);
  }
  const year = (parts.find((p) => p.type === 'year')?.value ?? '0000').padStart(4, '0');
  const month = (parts.find((p) => p.type === 'month')?.value ?? '01').padStart(2, '0');
  return `${year}-${month}`;
}

/** Calendar step on `YYYY-MM-DD` keys — UTC maths, no DST surprises. */
export function shiftDayKey(key: string, deltaDays: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10);
}

/** Calendar step on `YYYY-MM` keys. */
export function shiftMonthKey(key: string, deltaMonths: number): string {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + deltaMonths, 1)).toISOString().slice(0, 7);
}

/** Zero-filled daily series for the `days` days ending at `endDay` (inclusive). */
export function fillDaily(points: DailyPoint[], endDay: string, days: number): DaySeriesPoint[] {
  const byDay = new Map(points.map((p) => [p.day, p]));
  const out: DaySeriesPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = shiftDayKey(endDay, -i);
    const p = byDay.get(day);
    out.push({
      day,
      revenue: Number(p?.revenue ?? 0),
      sales: Number(p?.sales ?? 0),
      discounts: Number(p?.discounts ?? 0),
    });
  }
  return out;
}

/** Zero-filled monthly series for the `months` months ending at `endMonth` (inclusive). */
export function fillMonths(points: MonthlyPoint[], endMonth: string, months: number): MonthSeriesPoint[] {
  const byMonth = new Map(points.map((p) => [p.month, p]));
  const out: MonthSeriesPoint[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const month = shiftMonthKey(endMonth, -i);
    const p = byMonth.get(month);
    out.push({
      month,
      revenue: Number(p?.revenue ?? 0),
      sales: Number(p?.sales ?? 0),
      discounts: Number(p?.discounts ?? 0),
    });
  }
  return out;
}

/**
 * Percentage change between two periods. `null` means "not comparable"
 * (previous period had nothing): callers show a neutral dash instead of
 * a misleading +∞ / +100 %.
 */
export function pctChange(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) return null;
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / previous) * 100;
}

/** "+12,4 %" / "−3,1 %" (French typography, true minus sign). */
export function pctLabel(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const rounded = Math.round(Math.abs(value) * 10) / 10;
  if (rounded === 0) return '0 %';
  const abs = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(rounded);
  if (value > 0) return `+${abs} %`;
  return `−${abs} %`;
}

export function sumBy<T>(rows: T[], pick: (row: T) => number): number {
  return rows.reduce((acc, row) => acc + (Number(pick(row)) || 0), 0);
}

/** SVG path (viewBox 0 0 100 32) tracing the values left to right. */
export function sparklinePath(values: number[], width = 100, height = 32): string {
  if (!values.length) return '';
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  return values
    .map((v, i) => {
      const x = Number((i * step).toFixed(2));
      // A flat series sits mid-height instead of hugging the floor.
      const y = Number((span === 0 ? height / 2 : height - 3 - ((v - min) / span) * (height - 6)).toFixed(2));
      return `${i === 0 ? 'M' : 'L'}${x},${y}`;
    })
    .join(' ');
}

/** "12 déc." for `YYYY-MM-DD`. */
export function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(y, m - 1, d)));
}

/** "déc. 25" for `YYYY-MM`. */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', { month: 'short', year: '2-digit', timeZone: 'UTC' })
    .format(new Date(Date.UTC(y, m - 1, 15)));
}

/** Compact axis tick: 40 000 → "40 k". */
export function compactNumber(value: number): string {
  return new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

/**
 * Adds an alpha channel to a `#rgb`/`#rrggbb` token (chart area gradients).
 * Unknown formats are returned untouched so callers never get `rgba(NaN…)`.
 */
export function withAlpha(color: string, alpha: number): string {
  const raw = color.trim().replace(/^#/, '');
  const hex = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return color;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
