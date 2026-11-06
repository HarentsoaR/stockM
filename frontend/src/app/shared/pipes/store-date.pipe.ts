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
    const timeZone = this.configStore.current()?.timeZone || undefined;
    return new Intl.DateTimeFormat(
      'fr-FR',
      mode === 'date'
        ? { dateStyle: 'medium', timeZone }
        : { dateStyle: 'medium', timeStyle: 'short', timeZone },
    ).format(date);
  }
}
