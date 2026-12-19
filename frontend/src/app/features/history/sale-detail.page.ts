import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SalesApi } from '../../core/services/sales.api';
import { ToastService } from '../../core/services/toast.service';
import { AuthStore } from '../../core/services/auth.store';
import { SaleView } from '../../core/models/sales';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { StoreDatePipe } from '../../shared/pipes/store-date.pipe';
import { ReasonService } from '../../shared/reason-dialog';
import { paymentMethodLabel } from '../../shared/labels';

@Component({
  selector: 'app-sale-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, MoneyPipe, StoreDatePipe],
  template: `
    <a routerLink="/history" class="text-sm text-ink-subtle no-underline hover:text-ink">← Historique</a>

    @if (sale(); as s) {
      <div class="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 class="type-display m-0 text-[28px] text-ink">Vente {{ s.saleNumber }}</h1>
          <p class="mt-1 mb-0 text-sm text-ink-subtle">
            {{ s.createdAt | appDate }} · caissier {{ s.cashierName }} ·
            <span class="status-badge" [class.status-badge--success]="s.status === 'COMPLETED'" [class.status-badge--danger]="s.status !== 'COMPLETED'">{{ s.status === 'COMPLETED' ? 'Terminée' : 'Annulée' }}</span>
          </p>
        </div>
        <div class="flex items-start gap-1.5">
          @if (canCancel() && s.status === 'COMPLETED') {
            <button type="button" class="icon-action icon-action--danger" (click)="cancel()"
                    data-tip="Annuler la vente" aria-label="Annuler la vente">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="m15 9-6 6M9 9l6 6" />
              </svg>
            </button>
          }
          <button type="button" class="icon-action icon-action--framed" (click)="openReceipt()"
                  data-tip="Télécharger le reçu A6" aria-label="Télécharger le reçu A6">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 3v12" />
              <path d="m7 10 5 5 5-5" />
              <path d="M5 21h14" />
            </svg>
          </button>
        </div>
      </div>

      <section class="card mt-4 p-4">
        <h2 class="m-0 text-base text-ink">Articles</h2>
        <div class="mt-3 overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="text-left text-[12px] text-ink-tertiary">
                <th class="py-2 pr-3">Produit</th><th class="py-2 pr-3">Réf.</th><th class="py-2 pr-3">Couleur / Taille</th>
                <th class="py-2 pr-3">Qté</th><th class="py-2 pr-3">PU</th><th class="py-2 pr-3">Remise</th><th class="py-2 pr-3">Total ligne</th>
              </tr>
            </thead>
            <tbody>
              @for (item of s.items ?? []; track item.id) {
                <tr class="border-t border-hairline">
                  <td class="py-2 pr-3">{{ item.productName }} <span class="text-ink-tertiary">({{ item.categoryName }} / {{ item.modelName }})</span></td>
                  <td class="py-2 pr-3 font-mono-refs">{{ item.reference }}</td>
                  <td class="py-2 pr-3 text-ink-muted">{{ item.color || '—' }} / {{ item.size || '—' }}</td>
                  <td class="py-2 pr-3">{{ item.quantity }}</td>
                  <td class="py-2 pr-3">{{ item.unitPrice | appMoney }}</td>
                  <td class="py-2 pr-3 text-ink-muted">{{ item.discount | appMoney }}</td>
                  <td class="py-2 pr-3">{{ item.lineTotal | appMoney }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <div class="mt-4 grid gap-2 text-sm sm:max-w-sm">
          <div class="flex justify-between"><span class="text-ink-muted">Sous-total</span><span>{{ s.subtotal | appMoney }}</span></div>
          <div class="flex justify-between"><span class="text-ink-muted">Remise totale</span><span>{{ s.totalDiscount | appMoney }}</span></div>
          <div class="flex justify-between border-t border-hairline pt-2"><span class="text-ink">Total</span><strong>{{ s.total | appMoney }}</strong></div>
        </div>
      </section>

      <section class="card mt-4 p-4">
        <h2 class="m-0 text-base text-ink">Paiements</h2>
        <ul class="mt-2 divide-y divide-[var(--color-hairline)] text-sm">
          @for (p of s.payments ?? []; track p.id) {
            <li class="py-2 flex flex-wrap justify-between gap-2">
              <span>{{ paymentLabel(p.method) }} · {{ p.amount | appMoney }} (reçu {{ p.amountReceived | appMoney }}, monnaie {{ p.changeDue | appMoney }})</span>
              <span class="text-ink-tertiary text-[12px]">{{ p.paidAt | appDate }}{{ p.reference ? ' · ref ' + p.reference : '' }}</span>
            </li>
          } @empty {
            <li class="py-2 text-ink-tertiary">Aucun paiement enregistré.</li>
          }
        </ul>
        @if (s.cancelReason) {
          <p class="mt-3 mb-0 text-sm text-ink-muted">Annulée : {{ s.cancelReason }} ({{ s.cancelledAt | appDate }})</p>
        }
      </section>
    } @else {
      <p class="text-ink-subtle">Chargement…</p>
    }
  `,
})
export class SaleDetailPage {
  readonly saleId = input<string>();
  private readonly api = inject(SalesApi);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthStore);
  private readonly reasonService = inject(ReasonService);

  readonly sale = signal<SaleView | null>(null);

  canCancel(): boolean {
    return this.auth.hasAnyRole('ADMIN', 'MANAGER');
  }

  paymentLabel(method: string): string {
    return paymentMethodLabel(method);
  }

  ngOnInit(): void {
    this.load();
  }

  private load(): void {
    if (!this.saleId()) return;
    this.api.get(this.saleId()!).subscribe({
      next: (v) => this.sale.set(v),
      error: (e) => this.toast.error(e?.message ?? 'Introuvable'),
    });
  }

  async cancel(): Promise<void> {
    const s = this.sale();
    if (!s) return;
    const reason = await this.reasonService.open({
      title: `Annuler la vente ${s.saleNumber} ?`,
      message: 'Le stock sera restauré et la vente sera marquée annulée.',
      label: "Motif d'annulation",
      confirmLabel: 'Annuler la vente',
    });
    if (!reason) return;
    this.api.cancel(s.id, reason).subscribe({
      next: () => {
        this.toast.success('Vente annulée');
        this.load();
      },
      error: () => {},
    });
  }

  openReceipt(): void {
    const s = this.sale();
    if (!s) return;
    const url = this.api.receiptUrl(s.id);
    // Trigger download; a 503 RECEIPT_UNAVAILABLE surfaces via the interceptor toast.
    const a = document.createElement('a');
    a.href = url;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
}
