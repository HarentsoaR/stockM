import { describe, expect, it } from 'vitest';
import { formatMoney } from './money.pipe';

describe('formatMoney', () => {
  it('formats Ariary as whole currency units with the Ar suffix', () => {
    expect(formatMoney(12500, 'MGA').replace(/\u202f|\u00a0/g, ' ')).toBe('12 500 Ar');
    // 12.50 Ar rounds half-up to the nearest ariary denomination
    expect(formatMoney(12.5, 'ARI').replace(/\u202f|\u00a0/g, ' ')).toBe('13 Ar');
    expect(formatMoney(1234567.89, 'MGA').replace(/\u202f|\u00a0/g, ' ')).toBe('1 234 568 Ar');
  });

  it('formats other currencies with Intl and keeps the fallback dash', () => {
    expect(formatMoney(12.5, 'EUR')).toContain('12,50');
    expect(formatMoney(null, 'MGA')).toBe('—');
    expect(formatMoney(undefined, 'EUR')).toBe('—');
    expect(formatMoney('not-a-number', 'MGA')).toBe('not-a-number');
  });
});
