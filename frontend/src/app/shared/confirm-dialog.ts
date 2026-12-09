import { ChangeDetectionStrategy, Component, Injectable, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';

/** Dialog data. */
export interface ConfirmData {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
}

/** Consumes DialogData. Resolves the MatDialogRef on whether confirmed true. */
@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDialogModule, MatButtonModule],
  template: `
    <div class="p-1">
      <h2 class="type-display m-0 text-[20px] text-ink">{{ data.title }}</h2>
      <p class="mt-2 mb-0 text-[14px] leading-relaxed text-ink-muted" [innerHTML]="data.message"></p>
    </div>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Annuler</button>
      <button
        mat-flat-button
        [mat-dialog-close]="true"
        [style.background]="data.danger ? 'var(--color-danger)' : 'var(--color-cta)'"
        [style.color]="data.danger ? '#ffffff' : 'var(--color-on-cta)'">
        {{ data.confirmLabel ?? 'Confirmer' }}
      </button>
    </mat-dialog-actions>
  `,
})
export class ConfirmDialog {
  readonly data = inject<ConfirmData>(MAT_DIALOG_DATA);
  readonly dialogRef = inject(MatDialogRef<ConfirmDialog>);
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
      width: '420px',
      restoreFocus: false,
    });
    return ref.afterClosed().toPromise().then((result) => result === true);
  }
}
