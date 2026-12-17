import { describe, expect, it } from 'vitest';
import {
  compactNumber,
  dayKeyInZone,
  dayLabel,
  fillDaily,
  fillMonths,
  monthKeyInZone,
  monthLabel,
  pctChange,
  pctLabel,
  shiftDayKey,
  shiftMonthKey,
  sparklinePath,
  withAlpha,
} from './dashboard.data';

describe('dashboard data helpers', () => {
  it('steps day keys across month and year boundaries', () => {
    expect(shiftDayKey('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftDayKey('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftMonthKey('2026-01', -1)).toBe('2025-12');
    expect(shiftMonthKey('2026-12', 1)).toBe('2027-01');
  });

  it('reads the calendar day in the store timezone, not the browser one', () => {
    const instant = new Date('2026-12-17T23:30:00Z');
    expect(dayKeyInZone(instant, 'UTC')).toBe('2026-12-17');
    expect(dayKeyInZone(instant, 'Indian/Antananarivo')).toBe('2026-12-18');
    // garbage zone must not throw
    expect(dayKeyInZone(instant, 'STORE_TIMEZONE')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('reads the month key in the store timezone', () => {
    const instant = new Date('2026-12-31T23:30:00Z');
    expect(monthKeyInZone(instant, 'UTC')).toBe('2026-12');
    expect(monthKeyInZone(instant, 'Indian/Antananarivo')).toBe('2027-01');
    expect(monthKeyInZone(instant, 'NOT_A_ZONE')).toMatch(/^\d{4}-\d{2}$/);
  });

  it('zero-fills days with no sales instead of skipping them', () => {
    const series = fillDaily(
      [{ day: '2026-12-15', sales: 2, revenue: 300, discounts: 10 }],
      '2026-12-17',
      4,
    );
    expect(series.map((d) => d.day)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17']);
    expect(series.map((d) => d.revenue)).toEqual([0, 300, 0, 0]);
    expect(series[1].sales).toBe(2);
  });

  it('zero-fills months and keeps the requested window length', () => {
    const series = fillMonths([{ month: '2026-11', sales: 1, revenue: 50, discounts: 0 }], '2026-12', 3);
    expect(series.map((m) => m.month)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(series.map((m) => m.revenue)).toEqual([0, 50, 0]);
  });

  it('only returns a percentage when both periods are comparable', () => {
    expect(pctChange(120, 100)).toBeCloseTo(20);
    expect(pctChange(50, 100)).toBeCloseTo(-50);
    expect(pctChange(0, 0)).toBe(0);
    expect(pctChange(80, 0)).toBeNull();
    expect(pctLabel(12.44)).toBe('+12,4 %');
    expect(pctLabel(-3.1)).toBe('−3,1 %');
    expect(pctLabel(0.02)).toBe('0 %');
    expect(pctLabel(null)).toBe('—');
  });

  it('draws a sparkline that spans the box and flattens a constant series', () => {
    expect(sparklinePath([0, 10, 5])).toBe('M0,29 L50,3 L100,16');
    expect(sparklinePath([7, 7, 7])).toBe('M0,16 L50,16 L100,16');
    expect(sparklinePath([])).toBe('');
  });

  it('formats labels and chart ticks in French', () => {
    expect(dayLabel('2026-12-12')).toMatch(/^12\s+déc\.$/);
    expect(monthLabel('2026-12')).toMatch(/^déc\.\s*26$/);
    expect(compactNumber(40000).replace(/\s/g, ' ')).toBe('40 k');
  });

  it('adds alpha to hex tokens and leaves other formats untouched', () => {
    expect(withAlpha('#00274c', 0.25)).toBe('rgba(0, 39, 76, 0.25)');
    expect(withAlpha('#fff', 0.5)).toBe('rgba(255, 255, 255, 0.5)');
    expect(withAlpha('var(--x)', 0.2)).toBe('var(--x)');
  });
});
