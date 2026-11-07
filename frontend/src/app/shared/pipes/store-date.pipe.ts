import { inject, Pipe, PipeTransform } from '@angular/core';
import { ConfigStore } from '../../core/services/config.store';

/**
 * Formats ISO instants in the STORE timezone (from /api/v1/config, fallback
 * to the browser zone) — never silently in the browser's default zone.
 * Non-recent dates show date only; mode 'datetime' always shows both.
 */
@Pipe({ name: 'appDate' })
export class StoreDatePipe implements PipeTransform {
  private readonly configStore = inject(ConfigStore);

  transform(
    value: string | number | Date | null | undefined,
    mode: 'date' | 'datetime' = 'datetime',
  ): string {
    if (value === null || value === undefined || value === '') {
      return '—';
    }
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) {
      return String(value);
    }
    let timeZone: string | undefined;
    if (this.isValidTimeZone(this.configStore.current()?.timeZone)) {
      timeZone = this.configStore.current()!.timeZone!;
    }
    return new Intl.DateTimeFormat(
      'fr-FR',
      mode === 'date'
        ? { dateStyle: 'medium', timeZone }
        : { dateStyle: 'medium', timeStyle: 'short', timeZone },
    ).format(date);
  }

  /** Guards against placeholder/garbage zone values ("STORE_TIMEZONE", etc.):
      an invalid zone would throw and abort whole change-detection cycles. */
  private isValidTimeZone(zone?: string | null): boolean {
    if (!zone) {
      return false;
    }
    try {
      new Intl.DateTimeFormat('fr-FR', { timeZone: zone });
      return true;
    } catch {
      return false;
    }
  }
}
