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
  styles: `
    :host { display: block; }

    .sale-head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px 16px;
    }
    .sale-title-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .sale-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 10px;
      margin: 6px 0 0;
      font-size: 13px;
      color: var(--color-ink-subtle);
    }
    .sale-meta .dot { color: var(--color-ink-tertiary); }
    .sale-actions { display: flex; align-items: flex-start; gap: 6px; }

    .cancel-band {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      margin-top: 16px;
      padding: 12px 14px;
      border-radius: var(--radius-lg);
      border: 1px solid color-mix(in srgb, var(--color-danger) 35%, transparent);
      background: color-mix(in srgb, var(--color-danger) 8%, var(--color-surface-1));
      color: var(--color-ink);
      font-size: 13px;
      line-height: 1.5;
    }
    .cancel-band svg { flex: none; color: var(--color-danger); margin-top: 1px; }
    .cancel-band strong { font-weight: 700; }
    .cancel-band .cancel-note { color: var(--color-ink-muted); }

    .sale-grid {
      display: grid;
      gap: 16px;
      align-items: start;
    }
    @media (min-width: 1024px) {
      .sale-grid { grid-template-columns: minmax(0, 1.65fr) minmax(280px, 1fr); }
    }
    .sale-side { display: grid; gap: 16px; }
    .sale-card { padding: 18px 20px; }
    @media (max-width: 579px) {
      .sale-card { padding: 16px; }
    }

    .section-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .section-title {
      margin: 0;
      font-family: var(--font-display);
      font-size: 16px;
      font-weight: 600;
      letter-spacing: -0.01em;
      color: var(--color-ink);
    }
    .count-chip {
      display: inline-grid;
      place-items: center;
      min-width: 26px;
      height: 24px;
      padding: 0 9px;
      border-radius: var(--radius-pill);
      background: var(--color-surface-2);
      color: var(--color-ink-subtle);
      font-size: 12px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }

    .item-list {
      list-style: none;
      margin: 12px 0 0;
      padding: 0;
    }
    .item-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto auto;
      align-items: center;
      gap: 6px 16px;
      padding: 12px 0;
      border-top: 1px solid var(--color-hairline);
    }
    .item-row:first-child { border-top: 0; padding-top: 4px; }
    .item-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .item-name {
      font-size: 14px;
      font-weight: 600;
      color: var(--color-ink);
      overflow-wrap: anywhere;
    }
    .item-meta {
      font-size: 12px;
      color: var(--color-ink-tertiary);
    }
    .item-variant {
      font-size: 12px;
      color: var(--color-ink-subtle);
    }
    .item-qty {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 2px;
      white-space: nowrap;
    }
    .qty-pill {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: var(--radius-pill);
      background: var(--color-surface-2);
      border: 1px solid var(--color-hairline);
      font-size: 12px;
      font-weight: 700;
      color: var(--color-ink);
      font-variant-numeric: tabular-nums;
    }
    .item-unit { font-size: 11.5px; color: var(--color-ink-tertiary); font-variant-numeric: tabular-nums; }
    .item-discount { font-size: 11.5px; color: var(--color-warning); font-variant-numeric: tabular-nums; }
    .item-total {
      min-width: 96px;
      text-align: right;
      font-size: 14px;
      font-weight: 700;
      color: var(--color-ink);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .total-list {
      display: grid;
      gap: 8px;
      margin-top: 14px;
      font-size: 13.5px;
    }
    .total-line {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      color: var(--color-ink-muted);
      font-variant-numeric: tabular-nums;
    }
    .total-line strong { color: var(--color-ink); font-weight: 600; }
    .total-line--discount strong { color: var(--color-warning); }
    .total-line--grand {
      margin-top: 4px;
      padding-top: 12px;
      border-top: 1px solid var(--color-hairline);
      font-size: 15px;
      color: var(--color-ink);
    }
    .total-line--grand strong {
      font-family: var(--font-display);
      font-size: 22px;
      font-weight: 600;
      letter-spacing: -0.01em;
    }

    .pay-list { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
    .pay-row {
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid var(--color-hairline);
      background: var(--color-surface-2);
      min-width: 0;
    }
    .pay-top {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 10px;
    }
    .pay-method { font-size: 13px; font-weight: 700; color: var(--color-ink); }
    .pay-amount { font-size: 13px; font-weight: 700; color: var(--color-ink); font-variant-numeric: tabular-nums; }
    .pay-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 2px 8px;
      margin-top: 3px;
      font-size: 11.5px;
      color: var(--color-ink-tertiary);
      font-variant-numeric: tabular-nums;
    }

    .info-list { margin: 12px 0 0; display: grid; gap: 8px; }
    .info-row {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      font-size: 12.5px;
    }
    .info-row dt { color: var(--color-ink-tertiary); }
    .info-row dd { margin: 0; color: var(--color-ink); font-weight: 600; text-align: right; overflow-wrap: anywhere; }

    .state-box {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 34px 16px;
      text-align: center;
      font-size: 13px;
      color: var(--color-ink-tertiary);
    }

    @media (max-width: 479px) {
      .item-row {
        grid-template-columns: minmax(0, 1fr) auto;
      }
      .item-qty { grid-column: 2; grid-row: 2; align-items: flex-end; flex-direction: row; gap: 6px; }
      .item-total { grid-column: 2; grid-row: 1; min-width: 0; }
      .sale-actions .icon-action { width: 40px; height: 40px; border-radius: 10px; }
    }
  `,
  template: `
    <a routerLink="/history" class="text-sm text-ink-subtle no-underline hover:text-ink">← Historique</a>

    @if (loading()) {
      <section class="card mt-4 state-box" role="status">
        <span>Chargement de la vente…</span>
      </section>
    } @else if (failed()) {
      <section class="card mt-4 state-box" role="alert">
        <span>Impossible de charger cette vente.</span>
        <button type="button" class="text-action" (click)="load()">Réessayer</button>
      </section>
    } @else if (sale(); as s) {
      <header class="sale-head mt-2">
        <div class="min-w-0">
          <span class="type-eyebrow text-primary">Vente</span>
          <div class="sale-title-row mt-1">
            <h1 class="type-display m-0 text-[28px] text-ink">Vente {{ s.saleNumber }}</h1>
            <span
              class="status-badge"
              [class.status-badge--success]="s.status === 'COMPLETED'"
              [class.status-badge--danger]="s.status !== 'COMPLETED'">
              {{ s.status === 'COMPLETED' ? 'Terminée' : 'Annulée' }}
            </span>
          </div>
          <p class="sale-meta">
            <span>{{ s.createdAt | appDate }}</span>
            <span class="dot" aria-hidden="true">·</span>
            <span>Caissier : {{ s.cashierName || '—' }}</span>
            <span class="dot" aria-hidden="true">·</span>
            <span>{{ (s.items?.length ?? 0) }} article{{ (s.items?.length ?? 0) > 1 ? 's' : '' }}</span>
          </p>
        </div>
        <div class="sale-actions">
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
      </header>

      @if (s.status !== 'COMPLETED') {
        <div class="cancel-band" role="status">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <path d="m15 9-6 6M9 9l6 6" />
          </svg>
          <div>
            <strong>Vente annulée</strong>
            @if (s.cancelReason) {
              <span> — motif : {{ s.cancelReason }}</span>
            }
            @if (s.cancelledAt) {
              <span class="cancel-note"> · le {{ s.cancelledAt | appDate }}</span>
            }
          </div>
        </div>
      }

      <div class="sale-grid mt-4">
        <section class="card sale-card" aria-labelledby="sale-items-title">
          <div class="section-head">
            <h2 class="section-title" id="sale-items-title">Articles</h2>
            <span class="count-chip">{{ s.items?.length ?? 0 }}</span>
          </div>
          <ul class="item-list">
            @for (item of s.items ?? []; track item.id) {
              <li class="item-row">
                <div class="item-main">
                  <span class="item-name">{{ item.productName }}</span>
                  <span class="item-meta">{{ item.categoryName }} / {{ item.modelName }} · <span class="font-mono-refs">{{ item.reference }}</span></span>
                  <span class="item-variant">{{ item.color || '—' }} / {{ item.size || '—' }}</span>
                </div>
                <div class="item-qty">
                  <span class="qty-pill">{{ item.quantity }} ×</span>
                  <span class="item-unit">{{ item.unitPrice | appMoney }}</span>
                  @if (item.discount > 0) {
                    <span class="item-discount">−{{ item.discount | appMoney }}</span>
                  }
                </div>
                <div class="item-total">{{ item.lineTotal | appMoney }}</div>
              </li>
            } @empty {
              <li class="state-box">Aucun article sur cette vente.</li>
            }
          </ul>
        </section>

        <aside class="sale-side">
          <section class="card sale-card" aria-labelledby="sale-total-title">
            <h2 class="section-title" id="sale-total-title">Récapitulatif</h2>
            <div class="total-list">
              <div class="total-line"><span>Sous-total</span><strong>{{ s.subtotal | appMoney }}</strong></div>
              <div class="total-line total-line--discount"><span>Remise</span><strong>−{{ s.totalDiscount | appMoney }}</strong></div>
              <div class="total-line total-line--grand"><span>Total encaissé</span><strong>{{ s.total | appMoney }}</strong></div>
            </div>
          </section>

          <section class="card sale-card" aria-labelledby="sale-payment-title">
            <h2 class="section-title" id="sale-payment-title">Paiements</h2>
            <ul class="pay-list">
              @for (p of s.payments ?? []; track p.id) {
                <li class="pay-row">
                  <div class="pay-top">
                    <span class="pay-method">{{ paymentLabel(p.method) }}</span>
                    <span class="pay-amount">{{ p.amount | appMoney }}</span>
                  </div>
                  <div class="pay-meta">
                    <span>Reçu {{ p.amountReceived | appMoney }}</span>
                    <span>Monnaie {{ p.changeDue | appMoney }}</span>
                    <span>{{ p.paidAt | appDate }}</span>
                    @if (p.reference) { <span>Réf. {{ p.reference }}</span> }
                  </div>
                </li>
              } @empty {
                <li class="state-box">Aucun paiement enregistré.</li>
              }
            </ul>
          </section>

          <section class="card sale-card" aria-labelledby="sale-info-title">
            <h2 class="section-title" id="sale-info-title">Informations</h2>
            <dl class="info-list">
              <div class="info-row"><dt>Statut</dt><dd>{{ s.status === 'COMPLETED' ? 'Terminée' : 'Annulée' }}</dd></div>
              <div class="info-row"><dt>Caissier</dt><dd>{{ s.cashierName || '—' }}</dd></div>
              <div class="info-row"><dt>Date de vente</dt><dd>{{ s.createdAt | appDate }}</dd></div>
              @if (s.updatedAt) {
                <div class="info-row"><dt>Dernière mise à jour</dt><dd>{{ s.updatedAt | appDate }}</dd></div>
              }
              @if (s.cancelledAt) {
                <div class="info-row"><dt>Annulée le</dt><dd>{{ s.cancelledAt | appDate }}</dd></div>
              }
              @if (s.cancelledBy) {
                <div class="info-row"><dt>Annulée par</dt><dd>{{ s.cancelledBy }}</dd></div>
              }
            </dl>
          </section>
        </aside>
      </div>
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
  readonly loading = signal(true);
  readonly failed = signal(false);

  canCancel(): boolean {
    return this.auth.hasAnyRole('ADMIN', 'MANAGER');
  }

  paymentLabel(method: string): string {
    return paymentMethodLabel(method);
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    if (!this.saleId()) return;
    this.loading.set(true);
    this.failed.set(false);
    this.api.get(this.saleId()!).subscribe({
      next: (v) => {
        this.sale.set(v);
        this.loading.set(false);
      },
      error: (e) => {
        this.loading.set(false);
        this.failed.set(true);
        this.toast.error(e?.message ?? 'Introuvable');
      },
    });
  }

  async cancel(): Promise<void> {
    const s = this.sale();
    if (!s) return;
    const reason = await this.reasonService.open({
      title: `Annuler la vente ${s.saleNumber} ?`,
      message: 'Le stock des articles sera restauré et la vente sera marquée annulée. Cette action est définitive.',
      label: "Motif d'annulation",
      confirmLabel: 'Annuler la vente',
      cancelLabel: 'Retour',
      danger: true,
      placeholder: 'Ex. erreur de saisie, retour client…',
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
