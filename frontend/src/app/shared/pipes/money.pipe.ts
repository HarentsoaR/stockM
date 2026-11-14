import { inject, Pipe, PipeTransform } from '@angular/core';
import { ConfigStore } from '../../core/services/config.store';

/**
 * Formats money with the store currency (GET /api/v1/config → `currency`,
 * fallback EUR). Money values are backend-computed; this pipe only formats.
 *
 * Malagasy Ariary: ISO code MGA (legacy free-text ARI), symbol "Ar" —
 * format malgache « 12 500 Ar » (espace milliers, décimales seulement si
 * le montant en a une). Intl would round MGA to 0 decimals (12,50 → 13),
 * so Ariary is formatted manually; mirrors ReceiptService.money().
 */
const ARIARY_CODES = new Set(['MGA', 'ARI']);

@Pipe({ name: 'appMoney' })
export class MoneyPipe implements PipeTransform {
  private readonly configStore = inject(ConfigStore);

  transform(value: number | string | null | undefined, currencyOverride?: string): string {
    if (value === null || value === undefined || value === '') {
      return '—';
    }
    const currency = currencyOverride ?? this.configStore.current()?.currency ?? 'EUR';
    const amount = typeof value === 'string' ? Number(value) : value;
    if (Number.isNaN(amount)) {
      return String(value);
    }
    if (ARIARY_CODES.has(currency.toUpperCase())) {
      const fraction = Number.isInteger(amount) ? 0 : 2;
      const digits = new Intl.NumberFormat('fr-FR', {
        minimumFractionDigits: fraction,
        maximumFractionDigits: fraction,
      }).format(amount);
      return `${digits} Ar`;
    }
    try {
      return new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(amount);
    } catch {
      return `${amount.toFixed(2)} ${currency}`;
    }
  }
}
