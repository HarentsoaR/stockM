import { inject, Pipe, PipeTransform } from '@angular/core';
import { ConfigStore } from '../../core/services/config.store';

/**
 * Formats money with the store currency (GET /api/v1/config → `currency`,
 * fallback EUR). Money values are backend-computed; this pipe only formats.
 *
 * Malagasy Ariary: ISO code MGA (legacy free-text ARI), symbol "Ar" —
 * format malgache « 12 500 Ar » (espace milliers). Denominations are
 * 100..20000 Ar: a non-decimal currency, no decimal comma, amounts
 * render as whole ariary (rounded half-up). Mirrors ReceiptService.
 */
const ARIARY_CODES = new Set(['MGA', 'ARI']);

/** Pure formatter — shared by the MoneyPipe and ECharts tooltips/axes. */
export function formatMoney(
  value: number | string | null | undefined,
  currency = 'EUR',
): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const amount = typeof value === 'string' ? Number(value) : value;
  if (Number.isNaN(amount)) {
    return String(value);
  }
  if (ARIARY_CODES.has(currency.toUpperCase())) {
    // Ariary denominations run 100, 200, 500, 1000, 2000, 5000, 10000,
    // 20000 Ar — a non-decimal currency in practice: no decimal comma,
    // rounded to the nearest ariary.
    const digits = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(amount);
    return `${digits} Ar`;
  }
  try {
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

@Pipe({ name: 'appMoney' })
export class MoneyPipe implements PipeTransform {
  private readonly configStore = inject(ConfigStore);

  transform(value: number | string | null | undefined, currencyOverride?: string): string {
    const currency = currencyOverride ?? this.configStore.current()?.currency ?? 'EUR';
    return formatMoney(value, currency);
  }
}
