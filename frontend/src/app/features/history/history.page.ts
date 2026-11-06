import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { SalesApi } from '../../core/services/sales.api';
import { ToastService } from '../../core/services/toast.service';
import { SaleSummaryView } from '../../core/models/sales';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { StoreDatePipe } from '../../shared/pipes/store-date.pipe';
import { Paginator } from '../../shared/pagination';
import { AuthStore } from '../../core/services/auth.store';
import { ConfirmService } from '../../shared/confirm-dialog';

@Component({
  selector: 'app-history',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatSelectModule, MoneyPipe, StoreDatePipe, Paginator],
  template: `
    <h1 class="type-display m-0 text-[28px] text-ink">Historique des ventes</h1>
    <p class="mt-1 text-sm text-ink-subtle">Recherchez, filtrez, consultez les snapshots figés et annulez si autorisé.</p>

    <section class="card mt-4 p-4">
      <form [formGroup]="form" class="grid gap-3 sm:grid-cols-4">
        <label class="grid gap-1 text-[13px] text-ink-muted">N° vente
          <input formControlName="saleNumberLike" class="login-input" placeholder="Ex. 2026-0001" (input)="reload()" />
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Du
          <input formControlName="dateFrom" type="datetime-local" class="login-input" (change)="reload()" />
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Au
          <input formControlName="dateTo" type="datetime-local" class="login-input" (change)="reload()" />
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Statut
          <mat-select formControlName="status" panelClass="dark-panel" (selectionChange)="reload()">
            <mat-option value="">Tous</mat-option>
            <mat-option value="COMPLETED">Terminée</mat-option>
            <mat-option value="CANCELLED">Annulée</mat-option>
          </mat-select>
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Paiement
          <mat-select formControlName="paymentMethod" panelClass="dark-panel" (selectionChange)="reload()">
            <mat-option value="">Tous</mat-option>
            <mat-option value="CASH">Espèces</mat-option>
            <mat-option value="CARD">Carte</mat-option>
          </mat-select>
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Total min
          <input formControlName="minTotal" type="number" min="0" class="login-input" (change)="reload()" />
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Total max
          <input formControlName="maxTotal" type="number" min="0" class="login-input" (change)="reload()" />
        </label>
        <div class="flex items-end"><button type="button" mat-button (click)="reset()">Réinitialiser</button></div>
      </form>

      <div class="mt-4 overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="text-left text-[12px] text-ink-tertiary">
              <th class="py-2 pr-3">N° vente</th><th class="py-2 pr-3">Date</th><th class="py-2 pr-3">Caissier</th>
              <th class="py-2 pr-3">Paiement</th><th class="py-2 pr-3">Remise</th><th class="py-2 pr-3">Total</th>
              <th class="py-2 pr-3">Statut</th><th></th>
            </tr>
          </thead>
          <tbody>
            @for (s of items(); track s.id) {
              <tr class="border-t border-hairline">
                <td class="py-2 pr-3 font-mono-refs">
                  <a [routerLink]="['/history', s.id]" class="text-ink no-underline hover:underline">{{ s.saleNumber }}</a>
                </td>
                <td class="py-2 pr-3 text-ink-muted">{{ s.createdAt | appDate }}</td>
                <td class="py-2 pr-3">{{ s.cashierName }}</td>
                <td class="py-2 pr-3">{{ s.paymentMethod }}</td>
                <td class="py-2 pr-3 text-ink-muted">{{ s.totalDiscount | appMoney }}</td>
                <td class="py-2 pr-3">{{ s.total | appMoney }}</td>
                <td class="py-2 pr-3"><span class="status-badge">{{ s.status === 'COMPLETED' ? 'Terminée' : 'Annulée' }}</span></td>
                <td class="py-2 pr-3">
                  <div class="flex gap-1">
                    <a mat-button [routerLink]="['/history', s.id]">Détail</a>
                    @if (canCancel() && s.status === 'COMPLETED') {
                      <button mat-button (click)="cancel(s)">Annuler</button>
                    }
                  </div>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="8" class="py-8 text-center text-ink-tertiary">Aucune vente.</td></tr>
            }
          </tbody>
        </table>
      </div>

      <app-paginator
        [page]="page()" [totalPages]="totalPages()" [totalElements]="totalElements()"
        (goPage)="goToPage($event)" />
    </section>
  `,
})
export class HistoryPage {
  private readonly api = inject(SalesApi);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthStore);
  private readonly confirmService = inject(ConfirmService);

  readonly items = signal<SaleSummaryView[]>([]);
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);

  readonly form = this.fb.nonNullable.group({
    saleNumberLike: [''],
    dateFrom: [''],
    dateTo: [''],
    status: [''],
    paymentMethod: [''],
    minTotal: [null as number | null],
    maxTotal: [null as number | null],
  });

  canCancel(): boolean {
    return this.auth.hasAnyRole('ADMIN', 'MANAGER');
  }

  constructor() {
    this.reload();
  }

  reload(): void {
    const v = this.form.getRawValue();
    this.api.list(
      {
        saleNumberLike: v.saleNumberLike || undefined,
        dateFrom: v.dateFrom ? new Date(v.dateFrom).toISOString() : undefined,
        dateTo: v.dateTo ? new Date(v.dateTo).toISOString() : undefined,
        status: (v.status || undefined) as 'COMPLETED' | 'CANCELLED' | undefined,
        paymentMethod: (v.paymentMethod || undefined) as 'CASH' | 'CARD' | undefined,
        minTotal: v.minTotal ?? undefined,
        maxTotal: v.maxTotal ?? undefined,
      },
      { page: this.page(), size: 20, sort: 'createdAt,desc' },
    ).subscribe({
      next: (res) => {
        this.items.set(res.items);
        this.page.set(res.page);
        this.totalPages.set(res.totalPages);
        this.totalElements.set(res.totalElements);
      },
      error: () => {},
    });
  }

  goToPage(p: number): void {
    this.page.set(p);
    this.reload();
  }

  reset(): void {
    this.form.reset({
      saleNumberLike: '', dateFrom: '', dateTo: '', status: '', paymentMethod: '', minTotal: null, maxTotal: null,
    });
    this.page.set(0);
    this.reload();
  }

  async cancel(s: SaleSummaryView): Promise<void> {
    const reason = prompt('Motif d’annulation (obligatoire) :')?.trim();
    if (!reason) {
      this.toast.info('Motif requis pour annuler');
      return;
    }
    const ok = await this.confirmService.open({
      title: `Annuler la vente ${s.saleNumber} ?`,
      message: `Le stock sera restauré (CUSTOMER_RETURN) et la vente annulée.<br />Motif : ${reason}`,
      confirmLabel: 'Annuler la vente',
      danger: true,
    });
    if (!ok) return;
    this.api.cancel(s.id, reason).subscribe({
      next: () => {
        this.toast.success('Vente annulée');
        this.reload();
      },
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }
}
