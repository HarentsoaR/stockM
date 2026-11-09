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
import { paymentMethodLabel } from '../../shared/labels';
import { ConfirmService } from '../../shared/confirm-dialog';

@Component({
  selector: 'app-history',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatSelectModule, MoneyPipe, StoreDatePipe, Paginator],
  template: `
    <section class="card bg-surface-1 border border-hairline">
      <header class="p-4 sm:p-6">
        <h1 class="type-display m-0 text-[26px]">Historique des ventes</h1>
        <p class="mt-1 text-sm text-ink-subtle">Recherchez, filtrez, consultez les snapshots figés et annulez si autorisé.</p>
      </header>

      <section class="px-4 sm:px-6 pb-5">
        <form [formGroup]="form" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <label class="grid gap-1 text-[13px] text-ink-muted min-w-0">N° vente
            <input formControlName="saleNumberLike" class="login-input min-w-0" placeholder="Ex. 2026-0001" (input)="reload()" />
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted min-w-0">Du
            <input formControlName="dateFrom" type="datetime-local" class="login-input min-w-0" (change)="reload()" />
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted min-w-0">Au
            <input formControlName="dateTo" type="datetime-local" class="login-input min-w-0" (change)="reload()" />
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted min-w-0">Statut
            <mat-select formControlName="status" panelClass="dark-panel" (selectionChange)="reload()">
              <mat-option value="">Tous</mat-option>
              <mat-option value="COMPLETED">Terminée</mat-option>
              <mat-option value="CANCELLED">Annulée</mat-option>
            </mat-select>
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted min-w-0">Paiement
            <mat-select formControlName="paymentMethod" panelClass="dark-panel" (selectionChange)="reload()">
              <mat-option value="">Tous</mat-option>
              <mat-option value="CASH">Espèces</mat-option>
              <mat-option value="CARD">Carte</mat-option>
            </mat-select>
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted min-w-0">Total min
            <input formControlName="minTotal" type="number" min="0" class="login-input min-w-0" (change)="reload()" />
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted min-w-0">Total max
            <input formControlName="maxTotal" type="number" min="0" class="login-input min-w-0" (change)="reload()" />
          </label>
          <div class="sm:col-span-6 flex items-end justify-end">
            <button type="button" mat-button (click)="reset()">Réinitialiser</button>
          </div>
        </form>
      </section>

      <section class="p-4 sm:p-6 overflow-x-auto">
        @if (loading()) {
          <div class="text-center py-8 text-ink-subtle">
            <span>Chargement…</span>
          </div>
        } @else {
          @if (items().length === 0) {
            <div class="text-center py-12 text-ink-tertiary">
              <svg class="mx-auto mb-3" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <circle cx="9" cy="9" r="7" />
                <path d="M5 1h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
                <line x1="10" y1="11" x2="10" y2="17" />
                <line x1="15" y1="11" x2="15" y2="17" />
              </svg>
              <p>Aucune vente trouvée.</p>
              <p class="mt-2 text-sm">Essayez de modifier les critères de recherche.</p>
            </div>
          } @else {
            <table class="w-full text-sm capitalize">
              <thead>
                <tr class="text-left text-[12px] text-ink-tertiary border-b border-hairline bg-surface-2">
                  <th class="py-3 pr-3">N° vente</th><th class="py-3 pr-3">Date</th><th class="py-3 pr-3">Caissier</th>
                  <th class="py-3 pr-3">Paiement</th><th class="py-3 pr-3">Remise</th><th class="py-3 pr-3">Total</th>
                  <th class="py-3 pr-3">Statut</th><th class="py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (s of items(); track s.id) {
                  <tr class="border-t border-hairline cursor-pointer hover:bg-surface-1 transition-colors" [routerLink]="['/history', s.id]">
                    <td class="py-3 pr-3 font-mono-refs whitespace-nowrap">
                      <span class="font-medium text-ink">{{ s.saleNumber }}</span>
                      <span class="ml-2 text-[11px] text-ink-tertiary">#{{ s.id }}</span>
                    </td>
                    <td class="py-3 pr-3 text-ink-muted">{{ s.createdAt | appDate }}</td>
                    <td class="py-3 pr-3">{{ s.cashierName || '—' }}</td>
                    <td class="py-3 pr-3">{{ paymentLabel(s.paymentMethod) }}</td>
                    <td class="py-3 pr-3 text-ink-muted">{{ s.totalDiscount | appMoney }}</td>
                    <td class="py-3 pr-3 font-medium text-ink">{{ s.total | appMoney }}</td>
                    <td class="py-3 pr-3">
                      <span
                            class="status-badge"
                            [class.status-badge--success]="s.status === 'COMPLETED'"
                            [class.status-badge--danger]="s.status !== 'COMPLETED'">
                        {{ s.status === 'COMPLETED' ? 'Terminée' : 'Annulée' }}
                      </span>
                    </td>
                    <td class="py-3">
                      <div class="flex gap-1">
                        <a mat-button class="text-[12px]">Détail</a>
                        @if (canCancel() && s.status === 'COMPLETED') {
                          <button mat-button class="text-danger text-[12px]">Annuler</button>
                        }
                      </div>
                    </td>
                  </tr>
                } @empty {
                  <tr class="align-middle text-center text-ink-tertiary">
                    <td colspan="8" class="py-8">
                      <svg class="mx-auto mb-2" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                        <circle cx="9" cy="9" r="7" />
                        <path d="M5 1h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
                        <line x1="10" y1="11" x2="10" y2="17" />
                        <line x1="15" y1="11" x2="15" y2="17" />
                      </svg>
                      <p>Aucune vente.</p>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          }
        }
      </section>

      <section class="p-4 sm:p-6 flex justify-end gap-2">
        @if (totalPages() > 1) {
          <app-paginator
            [page]="page()" [totalPages]="totalPages()" [totalElements]="totalElements()"
            (goPage)="goToPage($event)" />
        }
      </section>
    </section>
  `,
})
export class HistoryPage {
  /** Wire enum → French display label (display only). */
  paymentLabel(method: string): string {
    return paymentMethodLabel(method);
  }
  private readonly api = inject(SalesApi);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthStore);
  private readonly confirmService = inject(ConfirmService);

  readonly items = signal<SaleSummaryView[]>([]);
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly loading = signal(false);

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
    this.loading.set(true);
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
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
      },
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
    const reason = prompt('Motif d\'annulation (obligatoire) :')?.trim();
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