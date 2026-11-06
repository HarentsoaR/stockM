import { inject, Pipe, PipeTransform } from '@angular/core';
import { ConfigStore } from '../../core/services/config.store';

/**
 * Formats money with the store currency (GET /api/v1/config → `currency`,
 * fallback EUR). Money values are backend-computed; this pipe only formats.
 */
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
    try {
      return new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(amount);
    } catch {
      return `${amount.toFixed(2)} ${currency}`;
    }
  }
}
