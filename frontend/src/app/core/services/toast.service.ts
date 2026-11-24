import { Injectable, inject, signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

/** Toast panel classes referenced in global styles for dark theming. */
export type ToastVariant = 'success' | 'info' | 'error';

/** Neutral, dark toast notifications (never raw stack traces). */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly snackBar = inject(MatSnackBar);

  /** Last message shown, or null — used by tests and e2e assertions. */
  readonly last = signal<string | null>(null);

  /** Dedupe: the interceptor and a page handler often report the same API error. */
  private lastShown: { message: string; at: number } | null = null;

  lastMessage(): string | null {
    return this.last();
  }

  success(message: string): void {
    this.show(message, 2500, ['toast', 'toast-success']);
  }

  info(message: string): void {
    this.show(message, 3500, ['toast', 'toast-info']);
  }

  error(message: string): void {
    this.show(message, 5000, ['toast', 'toast-error']);
  }

  private show(message: string, duration: number, panelClass: string[]): void {
    const now = Date.now();
    if (this.lastShown && this.lastShown.message === message && now - this.lastShown.at < 500) {
      return;
    }
    this.lastShown = { message, at: now };
    this.last.set(message);
    this.snackBar.open(message, undefined, { duration, panelClass });
  }
}
