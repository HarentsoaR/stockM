import { Injectable, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark';

/**
 * Light/dark theme. The dark palette is a derived override of the
 * Starbucks four-green system living in styles.css under
 * `html[data-theme="dark"]`; this service only owns the state:
 * persisted choice first, system preference otherwise.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private static readonly KEY = 'store-theme';
  private static readonly attr = 'data-theme';

  readonly theme = signal<ThemeMode>(ThemeService.initial());

  constructor() {
    // Applied in the constructor so the very first paint is already themed
    // (no white flash before some component read the signal).
    document.documentElement.setAttribute(ThemeService.attr, this.theme());
  }

  toggle(): ThemeMode {
    const next: ThemeMode = this.theme() === 'dark' ? 'light' : 'dark';
    this.theme.set(next);
    document.documentElement.setAttribute(ThemeService.attr, next);
    try {
      localStorage.setItem(ThemeService.KEY, next);
    } catch {
      // best-effort persistence
    }
    return next;
  }

  private static initial(): ThemeMode {
    try {
      const saved = localStorage.getItem(ThemeService.KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // storage blocked — fall through to system preference
    }
    return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }
}
