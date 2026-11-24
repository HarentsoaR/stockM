import { ChangeDetectionStrategy, Component, Injectable, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';

/** Data for a "tell us why" dialog (cancellation, adjustment, ...). */
export interface ReasonData {
  title: string;
  message?: string;
  label?: string;
  confirmLabel?: string;
}

/**
 * Small dialog that collects a mandatory free-text reason.
 * Resolves the trimmed reason, or null when the user backs out.
 */
@Component({
  selector: 'app-reason-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDialogModule, MatButtonModule, ReactiveFormsModule],
  template: `
    <div class="p-1">
      <h2 class="type-display m-0 text-[20px] text-ink">{{ data.title }}</h2>
      @if (data.message) {
        <p class="mt-2 mb-0 text-[14px] leading-relaxed text-ink-muted">{{ data.message }}</p>
      }
      <form [formGroup]="form" (ngSubmit)="submit()" class="mt-3">
        <label class="grid gap-1 text-[13px] text-ink-muted">
          {{ data.label ?? 'Motif' }}
          <textarea
            formControlName="reason"
            rows="3"
            maxlength="255"
            class="login-input"
            placeholder="Ex. erreur de saisie, retour client…"></textarea>
        </label>
        @if (form.controls.reason.touched && form.controls.reason.invalid) {
          <p class="mt-1 mb-0 text-[12px] text-danger">Le motif est obligatoire.</p>
        }
        <mat-dialog-actions align="end">
          <button type="button" mat-button mat-dialog-close>Retour</button>
          <button
            type="submit"
            mat-flat-button
            class="login-cta"
            [disabled]="form.invalid">
            {{ data.confirmLabel ?? 'Confirmer' }}
          </button>
        </mat-dialog-actions>
      </form>
    </div>
  `,
})
export class ReasonDialog {
  readonly data = inject<ReasonData>(MAT_DIALOG_DATA);
  readonly dialogRef = inject(MatDialogRef<ReasonDialog, string | null>);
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
      width: '440px',
      restoreFocus: false,
    });
    return ref.afterClosed().toPromise().then((result) => {
      const reason = (result ?? '').trim();
      return reason ? reason : null;
    });
  }
}
