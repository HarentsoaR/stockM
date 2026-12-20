import { ChangeDetectionStrategy, Component, Injectable, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';

/** Data for a "tell us why" dialog (cancellation, adjustment, ...). */
export interface ReasonData {
  title: string;
  message?: string;
  label?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Risky actions (sale cancellation) use the destructive colour. */
  danger?: boolean;
  placeholder?: string;
}

/**
 * Small dialog that collects a mandatory free-text reason.
 * Resolves the trimmed reason, or null when the user backs out.
 */
@Component({
  selector: 'app-reason-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDialogModule, ReactiveFormsModule],
  styles: `
    :host { display: block; }
    .reason-card {
      padding: 22px 22px 18px;
      background: var(--color-surface-1);
      color: var(--color-ink);
    }
    .reason-head {
      display: flex;
      align-items: flex-start;
      gap: 14px;
    }
    .reason-icon {
      flex: none;
      display: grid;
      place-items: center;
      width: 42px;
      height: 42px;
      border-radius: 12px;
      background: var(--color-primary-soft);
      color: var(--color-primary);
    }
    .reason-icon--danger {
      background: color-mix(in srgb, var(--color-danger) 12%, transparent);
      color: var(--color-danger);
    }
    .reason-title {
      margin: 0;
      font-family: var(--font-display);
      font-size: 18px;
      font-weight: 600;
      line-height: 1.3;
      letter-spacing: -0.01em;
      color: var(--color-ink);
    }
    .reason-message {
      margin: 6px 0 0;
      font-size: 13.5px;
      line-height: 1.55;
      color: var(--color-ink-muted);
    }
    .reason-field {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: 16px;
    }
    .reason-field-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
    }
    .reason-label {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.01em;
      color: var(--color-ink-muted);
    }
    .reason-count {
      font-size: 11px;
      color: var(--color-ink-tertiary);
      font-variant-numeric: tabular-nums;
    }
    .reason-card textarea {
      resize: vertical;
      min-height: 92px;
      width: 100%;
      line-height: 1.5;
    }
    .reason-hint {
      margin: 0;
      font-size: 11.5px;
      line-height: 1.45;
      color: var(--color-ink-tertiary);
    }
    .reason-confirm {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 20px;
    }
    .reason-confirm .btn-danger,
    .reason-confirm .btn-primary {
      min-width: 132px;
    }
    @media (max-width: 479px) {
      .reason-card { padding: 18px 16px 14px; }
      .reason-confirm { flex-direction: column-reverse; }
      .reason-confirm button { width: 100%; }
    }
  `,
  template: `
    <div class="reason-card" role="dialog" aria-modal="true" [attr.aria-label]="data.title">
      <div class="reason-head">
        <span class="reason-icon" [class.reason-icon--danger]="data.danger" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            @if (data.danger) {
              <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
              <path d="M12 9v4M12 17h.01" />
            } @else {
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
            }
          </svg>
        </span>
        <div class="min-w-0">
          <h2 class="reason-title">{{ data.title }}</h2>
          @if (data.message) {
            <p class="reason-message">{{ data.message }}</p>
          }
        </div>
      </div>
      <form [formGroup]="form" (ngSubmit)="submit()">
        <label class="reason-field">
          <span class="reason-field-head">
            <span class="reason-label">{{ data.label ?? 'Motif' }} *</span>
            <span class="reason-count">{{ form.controls.reason.value.length }}/255</span>
          </span>
          <textarea
            formControlName="reason"
            rows="3"
            maxlength="255"
            class="login-input"
            [attr.placeholder]="data.placeholder ?? 'Ex. erreur de saisie, retour client…'"></textarea>
        </label>
        @if (form.controls.reason.touched && form.controls.reason.invalid) {
          <p class="field-error mt-1 mb-0">Le motif est obligatoire.</p>
        } @else {
          <p class="reason-hint mt-1">Le motif est conservé dans l'historique de la vente.</p>
        }
        <div class="reason-confirm">
          <button type="button" class="btn-quiet" (click)="dialogRef.close(null)">
            {{ data.cancelLabel ?? 'Retour' }}
          </button>
          <button
            type="submit"
            [class]="data.danger ? 'btn-danger' : 'btn-primary'"
            [disabled]="form.invalid">
            {{ data.confirmLabel ?? 'Confirmer' }}
          </button>
        </div>
      </form>
    </div>
  `,
})
export class ReasonDialog {
  readonly data = inject<ReasonData>(MAT_DIALOG_DATA);
  readonly dialogRef = inject<MatDialogRef<ReasonDialog, string | null>>(MatDialogRef);
  private readonly fb = inject(FormBuilder);

  readonly form = this.fb.nonNullable.group({
    reason: ['', [Validators.required, Validators.maxLength(255)]],
  });

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.dialogRef.close(this.form.getRawValue().reason.trim());
  }
}

/** Imperative helper: `const reason = await reasonDialog.open({...})`. */
@Injectable({ providedIn: 'root' })
export class ReasonService {
  private readonly dialog = inject(MatDialog);

  open(data: ReasonData): Promise<string | null> {
    const ref = this.dialog.open(ReasonDialog, {
      data,
      width: '460px',
      maxWidth: 'calc(100vw - 24px)',
      restoreFocus: false,
      panelClass: 'reason-dialog-panel',
    });
    return ref.afterClosed().toPromise().then((result) => {
      const reason = (result ?? '').trim();
      return reason ? reason : null;
    });
  }
}
