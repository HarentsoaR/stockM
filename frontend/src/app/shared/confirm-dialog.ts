import { ChangeDetectionStrategy, Component, Injectable, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';

/** Dialog data. */
export interface ConfirmData {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Destructive actions get the red treatment and a warning glyph. */
  danger?: boolean;
  /** Short consequence line shown under the message (optional). */
  note?: string;
}

/**
 * Confirmation dialog for consequential actions: archiving/restoring
 * catalogue entries, deleting images or variants, deactivating/reactivating
 * accounts, clearing a cart. Everyday reversible edits never ask.
 */
@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDialogModule],
  styles: `
    :host { display: block; }
    .confirm-card {
      padding: 22px 22px 18px;
      background: var(--color-surface-1);
      color: var(--color-ink);
    }
    .confirm-head {
      display: flex;
      align-items: flex-start;
      gap: 14px;
    }
    .confirm-icon {
      flex: none;
      display: grid;
      place-items: center;
      width: 42px;
      height: 42px;
      border-radius: 12px;
      background: var(--color-primary-soft);
      color: var(--color-primary);
    }
    .confirm-icon--danger {
      background: color-mix(in srgb, var(--color-danger) 12%, transparent);
      color: var(--color-danger);
    }
    .confirm-title {
      margin: 0;
      font-family: var(--font-display);
      font-size: 18px;
      font-weight: 600;
      line-height: 1.3;
      letter-spacing: -0.01em;
      color: var(--color-ink);
    }
    .confirm-message {
      margin: 6px 0 0;
      font-size: 13.5px;
      line-height: 1.55;
      color: var(--color-ink-muted);
    }
    .confirm-note {
      margin: 10px 0 0;
      padding: 9px 12px;
      border-radius: 10px;
      border: 1px solid var(--color-hairline);
      background: var(--color-surface-2);
      font-size: 12px;
      line-height: 1.5;
      color: var(--color-ink-subtle);
    }
    .confirm-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 20px;
    }
    .confirm-actions .btn-danger,
    .confirm-actions .btn-primary {
      min-width: 112px;
    }
    @media (max-width: 479px) {
      .confirm-card { padding: 18px 16px 14px; }
      .confirm-actions { flex-direction: column-reverse; }
      .confirm-actions button { width: 100%; }
    }
  `,
  template: `
    <div class="confirm-card" role="alertdialog" aria-modal="true" [attr.aria-label]="data.title">
      <div class="confirm-head">
        <span class="confirm-icon" [class.confirm-icon--danger]="data.danger" aria-hidden="true">
          @if (data.danger) {
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
              <path d="M12 9v4M12 17h.01" />
            </svg>
          } @else {
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10" />
              <path d="M12 16v-4M12 8h.01" />
            </svg>
          }
        </span>
        <div class="min-w-0">
          <h2 class="confirm-title">{{ data.title }}</h2>
          <p class="confirm-message">{{ data.message }}</p>
          @if (data.note) {
            <p class="confirm-note">{{ data.note }}</p>
          }
        </div>
      </div>
      <div class="confirm-actions">
        <button type="button" class="btn-quiet" (click)="dialogRef.close(false)">
          {{ data.cancelLabel ?? 'Annuler' }}
        </button>
        <button
          type="button"
          [class]="data.danger ? 'btn-danger' : 'btn-primary'"
          (click)="dialogRef.close(true)">
          {{ data.confirmLabel ?? 'Confirmer' }}
        </button>
      </div>
    </div>
  `,
})
export class ConfirmDialog {
  readonly data = inject<ConfirmData>(MAT_DIALOG_DATA);
  readonly dialogRef = inject(MatDialogRef<ConfirmDialog, boolean>);
}

/**
 * Imperative helper: `const ok = await confirmDialog.open({ ... })` —
 * resolves true only when the user confirms.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly dialog = inject(MatDialog);

  open(data: ConfirmData): Promise<boolean> {
    const ref = this.dialog.open(ConfirmDialog, {
      data,
      width: '440px',
      maxWidth: 'calc(100vw - 24px)',
      restoreFocus: false,
      panelClass: 'confirm-dialog-panel',
    });
    return ref.afterClosed().toPromise().then((result) => result === true);
  }
}
