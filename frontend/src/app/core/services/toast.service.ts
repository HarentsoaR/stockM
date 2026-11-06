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

  lastMessage(): string | null {
    return this.last();
  }

  success(message: string): void {
    this.last.set(message);
    this.snackBar.open(message, undefined, {
      duration: 2500,
      panelClass: ['toast', 'toast-success'],
    });
  }

  info(message: string): void {
    this.last.set(message);
    this.snackBar.open(message, undefined, {
      duration: 3500,
      panelClass: ['toast', 'toast-info'],
    });
  }

  error(message: string): void {
    this.last.set(message);
    this.snackBar.open(message, undefined, {
      duration: 5000,
      panelClass: ['toast', 'toast-error'],
    });
  }
}
