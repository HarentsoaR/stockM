import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ConfigView } from '../models/settings';
import { SettingsApi } from './settings.api';

/**
 * Holds the non-sensitive store configuration (GET /api/v1/config):
 * currency, store timezone, store name — loaded after authentication and
 * consumed by the money/date shared pipes.
 */
@Injectable({ providedIn: 'root' })
export class ConfigStore {
  private readonly api = inject(SettingsApi);
  private readonly config = signal<ConfigView | null>(null);

  readonly current = this.config.asReadonly();

  /** Load the config once after authentication; refresh() is idempotent. */
  async load(): Promise<ConfigView | null> {
    try {
      this.config.set(await firstValueFrom(this.api.getConfig()));
    } catch {
      // Config is never a hard blocker: UI falls back to defaults.
      this.config.set(null);
    }
    return this.config();
  }

  clear(): void {
    this.config.set(null);
  }
}
