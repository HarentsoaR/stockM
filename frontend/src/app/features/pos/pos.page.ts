import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatSelectModule } from '@angular/material/select';
import { gsap } from 'gsap';
import { SalesApi } from '../../core/services/sales.api';
import { ProductsApi, CatalogDataApi } from '../../core/services/products.api';
import { ToastService } from '../../core/services/toast.service';
import { InventoryItemView } from '../../core/models/inventory';
import { CategoryView } from '../../core/models/catalog';
import { PaymentMethod, SaleView } from '../../core/models/sales';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { ConfigStore } from '../../core/services/config.store';
import { Paginator } from '../../shared/pagination';
import { AuthStore } from '../../core/services/auth.store';
import { ConfirmService } from '../../shared/confirm-dialog';

interface CartLine {
  item: InventoryItemView;
  qty: number;
  overridePrice?: number;
}

interface CartChange {
  variantId: string;
  type: 'add' | 'inc' | 'dec' | 'remove' | 'qty';
}

/**
 * Encaissement (POS). Mode Opérate : le motion sert la continuité et le
 * feedback — pas de chorégraphie d'entrée. Le moment focal est l'encaissement
 * réussi (GSAP : le panier devient une confirmation avec check dessiné).
 */
@Component({
  selector: 'app-pos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatSelectModule, MoneyPipe, Paginator],
  styles: `
    /* Tile selected/in-cart ring — PDP size-selector pattern (2px Green Accent). */
    .tile-selected {
      outline: 2px solid var(--color-primary);
      outline-offset: 2px;
    }
    /* Starbucks numeric stepper: circular 32px outlined buttons. */
    .stepper-btn {
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      border: 1px solid var(--color-hairline-strong);
      background: var(--color-surface-1);
      color: var(--color-ink);
      cursor: pointer;
      transition: all 0.2s ease;
      flex: none;
    }
    .stepper-btn:hover:not(:disabled) {
      border-color: var(--color-primary);
      color: var(--color-primary);
    }
    .stepper-btn:active:not(:disabled) {
      transform: scale(0.92);
    }
    .stepper-btn:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }
    /* Quick-cash chips */
    .cash-chip {
      padding: 6px 14px;
      border: 1px solid var(--color-hairline-strong);
      border-radius: var(--radius-pill);
      background: var(--color-surface-1);
      color: var(--color-ink-muted);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s ease;
    }
    .cash-chip:hover {
      border-color: var(--color-primary);
      color: var(--color-primary);
    }
    .cash-chip:active {
      transform: scale(0.94);
    }
    .cart-scroll {
      max-height: calc(100vh - 9.5rem);
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: var(--color-hairline-tertiary) transparent;
    }
    /* Success takeover actions — two round icon buttons on the navy band:
       print (gold, primary) and start a new sale (ghost). */
    .success-actions {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
    }
    .success-actions .icon-action {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      border-color: color-mix(in srgb, var(--color-inverse-ink) 28%, transparent);
      background: color-mix(in srgb, var(--color-inverse-ink) 10%, transparent);
      color: var(--color-inverse-ink);
    }
    .success-actions .icon-action:hover:not(:disabled) {
      background: color-mix(in srgb, var(--color-inverse-ink) 20%, transparent);
      color: var(--color-inverse-ink);
    }
    .success-actions .icon-action--gold {
      border-color: transparent;
      background: var(--color-cta);
      color: var(--color-on-cta);
    }
    .success-actions .icon-action--gold:hover:not(:disabled) {
      background: var(--color-cta-hover);
      color: var(--color-on-cta);
    }
  `,
  template: `
    <header>
      <h1 class="type-display m-0 text-[26px]">Encaissement</h1>
      <p class="mt-1 text-sm text-ink-subtle">
        Cliquez un article pour l'ajouter au panier.
      </p>
    </header>

    <div class="mt-4 grid items-start gap-4 pb-24 lg:grid-cols-[1fr_360px] lg:pb-0">
      <!-- CATALOG -->
      <section class="card p-4">
        <form [formGroup]="searchForm" class="grid gap-3 sm:grid-cols-[1fr_180px_auto]">
          <label class="grid gap-1 text-[13px] text-ink-muted">Recherche
            <input formControlName="search" class="login-input" placeholder="Produit / référence" (input)="reload()" />
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted">Catégorie
            <mat-select formControlName="categoryId" panelClass="dark-panel" (selectionChange)="reload()">
              <mat-option value="">Toutes</mat-option>
              @for (c of categories(); track c.id) { <mat-option [value]="c.id">{{ c.name }}</mat-option> }
            </mat-select>
          </label>
          <div class="flex items-end">
            <button type="button" class="icon-action icon-action--framed" (click)="resetSearch()"
                    data-tip="Réinitialiser les filtres" aria-label="Réinitialiser les filtres">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          </div>
        </form>

        <div class="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          @for (item of catalog(); track item.variantId) {
            <button
              type="button"
              (click)="addToCart(item)"
              class="tile card card-hover relative flex flex-col gap-1 p-3 text-left"
              [class.tile-selected]="(inCartQty().get(item.variantId) ?? 0) > 0"
              [attr.aria-label]="'Ajouter ' + item.productName + ' ' + (item.colorName || '') + ' ' + (item.sizeLabel || '')">
              @if ((inCartQty().get(item.variantId) ?? 0) > 0) {
                <span
                  class="cart-qty-badge pin-badge absolute right-2 top-2 z-10 grid h-7 min-w-7 place-items-center rounded-full px-1.5 text-[12px] font-bold">
                  ×{{ inCartQty().get(item.variantId) }}
                </span>
              }
              @if (item.variantImagePath || item.imagePath) {
                <img [src]="item.variantImagePath
                       ? productsApi.variantImageUrl(item.variantId, item.variantImagePath)
                       : productsApi.imageUrl(item.productId, item.imagePath)"
                     class="h-28 w-full rounded-lg object-cover" alt="" />
              } @else {
                <span class="grid h-28 w-full place-items-center rounded-lg bg-surface-2">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--color-ink-tertiary)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                    <path d="M3 6h18" /><path d="M16 10a4 4 0 0 1-8 0" />
                  </svg>
                </span>
              }
              <span class="text-sm text-ink"><strong>{{ item.productName }}</strong></span>
              <span class="text-[12px] text-ink-tertiary">{{ item.colorName || '—' }} / {{ item.sizeLabel || '—' }} · {{ item.reference }}</span>
              <span class="flex items-center justify-between">
                <span class="text-[15px] font-semibold text-ink">{{ item.price | appMoney }}</span>
                <span class="status-badge" [class.status-badge--success]="item.stockQuantity > lowStockThreshold" [class.status-badge--danger]="item.stockQuantity <= lowStockThreshold">Stock {{ item.stockQuantity }}</span>
              </span>
              <span class="sr-only" aria-hidden="true"></span>
            </button>
          } @empty {
            <div class="sm:col-span-2 xl:col-span-3 text-center py-10 text-ink-tertiary">
              <svg class="mx-auto mb-3" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" />
              </svg>
              <p class="m-0">Aucun article vendable pour ces critères.</p>
            </div>
          }
        </div>

        <app-paginator
          [page]="page()" [totalPages]="totalPages()" [totalElements]="totalElements()"
          (goPage)="goToPage($event)" />
      </section>

      <!-- CART -->
      <aside id="cart-panel" class="card sticky top-4 flex max-h-[calc(100vh-2rem)] flex-col p-4" data-testid="pos-cart">
        <h2 class="m-0 flex items-center gap-2 text-[15px] font-semibold text-ink">
          Panier
          @if (lines().length > 0) {
            <span
              #cartCount
              class="cart-count-pill pin-badge grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[12px] font-bold">{{ lines().length }}</span>
          }
        </h2>

        @if (doneSale(); as sale) {
          <!-- SUCCESS TAKEOVER — the authored GSAP moment -->
          <div #successPanel data-success class="mt-3 grid gap-3 rounded-xl p-4 text-center" style="background: var(--color-house);">
            <span #successCheck class="mx-auto place-items-center" aria-hidden="true">
              <svg width="56" height="56" viewBox="0 0 56 56" fill="none">
                <circle cx="28" cy="28" r="26" stroke="none" style="stroke: rgba(255,255,255,0.25);" stroke-width="2" />
                <path
                  class="check-path"
                  d="M17 29.5 25 37.5 39 21"
                  style="stroke: var(--color-accent); stroke-width: 3.5; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 34; stroke-dashoffset: 34;" />
              </svg>
            </span>
            <p class="m-0 text-[17px] font-semibold" style="color: var(--color-inverse-ink);">Vente {{ sale.saleNumber }} encaissée</p>
            <p class="m-0 text-[24px]" style="color: var(--color-accent); font-weight: 600;">{{ sale.total | appMoney }}</p>
            <div class="success-actions">
              <button type="button" class="icon-action icon-action--gold" (click)="printReceipt()"
                      data-tip="Imprimer le reçu (A6)" aria-label="Imprimer le reçu (A6)">
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M6 9V3h12v6" />
                  <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                  <rect x="6" y="14" width="12" height="8" rx="1" />
                </svg>
              </button>
              <button type="button" class="icon-action" (click)="resetForNext()"
                      data-tip="Nouvelle vente" aria-label="Nouvelle vente">
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </button>
            </div>
          </div>
        } @else {
          @if (lines().length === 0) {
            <div class="grid place-items-center gap-2 py-10 text-center text-ink-tertiary">
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                <path d="M3 6h18" /><path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
              <p class="m-0 text-sm">Cliquez sur un article<br />pour l'ajouter au panier.</p>
            </div>
          } @else {
            <div class="cart-scroll -mx-1 mt-2 px-1">
              <ul class="grid gap-2">
                @for (line of lines(); track line.item.variantId) {
                  <li [attr.data-line]="line.item.variantId" class="grid gap-1.5 rounded-lg border border-hairline p-2.5">
                    <div class="flex items-start justify-between gap-2">
                      <div class="min-w-0">
                        <span class="block truncate text-sm font-semibold text-ink">{{ line.item.productName }}</span>
                        <span class="text-[12px] text-ink-tertiary">{{ line.item.colorName || '—' }} / {{ line.item.sizeLabel || '—' }} · {{ line.item.price | appMoney }}</span>
                      </div>
                      <button
                        type="button"
                        class="grid h-7 w-7 flex-none place-items-center rounded-full border border-hairline text-ink-tertiary transition hover:border-danger hover:text-danger"
                        (click)="removeLine(line.item.variantId)"
                        aria-label="Retirer du panier">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                          <path d="M18 6 6 18M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                      <span class="inline-flex items-center gap-2" role="group" aria-label="Quantité">
                        <button type="button" class="stepper-btn" (click)="decQty(line)" [disabled]="line.qty <= 1" aria-label="Diminuer la quantité">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
                        </button>
                        <span class="min-w-6 text-center text-[15px] font-bold text-ink" aria-live="polite">{{ line.qty }}</span>
                        <button type="button" class="stepper-btn" (click)="incQty(line)" [disabled]="line.qty >= line.item.stockQuantity" aria-label="Augmenter la quantité">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                        </button>
                      </span>
                      <span class="line-total text-[15px] font-semibold text-ink" [attr.x-name]="line.item.variantId">{{ (line.overridePrice ?? line.item.price) * line.qty | appMoney }}</span>
                    </div>
                    @if (canOverride()) {
                      <input
                        type="number"
                        min="0"
                        step="1"
                        [value]="line.overridePrice ?? ''"
                        (input)="setPrice(line.item.variantId, $any($event.target).valueAsNumber)"
                        class="login-input w-full"
                        placeholder="Prix imposé (optionnel, ≤ prix catalogue)" />
                    }
                  </li>
                }
              </ul>
            </div>

            <div class="border-t border-hairline pt-3">
              <div class="flex items-center justify-between">
                <span class="text-sm text-ink-muted">Total provisoire</span>
                <strong #totalValue data-total class="text-[20px] text-ink tracking-[-0.01em]">{{ provisionalTotal() | appMoney }}</strong>
              </div>
            </div>

            <form [formGroup]="payForm" (ngSubmit)="checkout()" class="grid gap-2.5 border-t border-hairline pt-3">
              <label class="grid gap-1 text-[13px] text-ink-muted">Paiement
                <mat-select formControlName="paymentMethod" panelClass="dark-panel">
                  <mat-option value="CASH">Espèces</mat-option>
                  <mat-option value="CARD">Carte</mat-option>
                </mat-select>
              </label>
              @if (payForm.value.paymentMethod === 'CASH') {
                <div class="grid gap-1.5 text-[13px] text-ink-muted">
                  <span>Montant reçu</span>
                  <div class="flex flex-wrap gap-1.5" role="group" aria-label="Montants rapides">
                    @for (opt of quickCash(); track opt) {
                      <button type="button" class="cash-chip" (click)="setCash(opt)">{{ opt | appMoney }}</button>
                    }
                  </div>
                  <input formControlName="cashReceived" type="number" min="0" step="1" class="login-input" placeholder="Ou saisir un montant…" />
                  <span>Monnaie : <strong class="text-ink">{{ changeDue() | appMoney }}</strong></span>
                </div>
              }
              <button type="submit" class="btn-primary w-full" [disabled]="payForm.invalid || lines().length === 0 || checkingOut()">
                {{ checkingOut() ? 'Encaissement…' : 'Encaisser ' + (provisionalTotal() | appMoney) }}
              </button>
              <div class="flex justify-center pt-0.5">
                <button type="button" class="icon-action icon-action--danger" (click)="clearCart()"
                        data-tip="Vider le panier" aria-label="Vider le panier">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                       stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M3 6h18" />
                    <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                    <path d="M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6" />
                    <path d="M10 11v6M14 11v6" />
                  </svg>
                </button>
              </div>
            </form>
          }
        }
      </aside>
    </div>

    <!-- Mobile floating cart bar -->
    @if (lines().length > 0 && !doneSale()) {
      <button
        type="button"
        class="cart-bar fixed inset-x-4 bottom-4 z-20 flex items-center justify-between rounded-full px-5 py-3 lg:hidden"
        style="background: var(--color-house); color: var(--color-inverse-ink); box-shadow: var(--shadow-float);"
        (click)="scrollToCart()">
        <span class="flex items-center gap-2 text-[14px] font-semibold">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" /><path d="M3 6h18" /><path d="M16 10a4 4 0 0 1-8 0" />
          </svg>
          {{ lines().length }} article(s)
        </span>
        <span class="text-[14px] font-bold">{{ provisionalTotal() | appMoney }} — Panier</span>
      </button>
    }
  `,
})
export class PosPage {
  private readonly api = inject(SalesApi);
  readonly productsApi = inject(ProductsApi);
  private readonly catalogApi = inject(CatalogDataApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthStore);
  private readonly config = inject(ConfigStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly catalog = signal<InventoryItemView[]>([]);
  readonly categories = signal<CategoryView[]>([]);
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly lowStockThreshold = 3;

  readonly lines = signal<CartLine[]>([]);
  readonly doneSale = signal<SaleView | null>(null);
  readonly checkingOut = signal(false);
  private readonly lastCartChange = signal<CartChange | null>(null);

  readonly searchForm = this.fb.nonNullable.group({ search: [''], categoryId: [''] });

  readonly payForm = this.fb.nonNullable.group({
    paymentMethod: ['CASH' as PaymentMethod],
    cashReceived: [null as number | null],
  });

  /** Cash field as a signal so `changeDue` recomputes on every keystroke/chip. */
  private readonly cashReceived = toSignal(this.payForm.controls.cashReceived.valueChanges, {
    initialValue: this.payForm.controls.cashReceived.value,
  });

  readonly provisionalTotal = computed(() =>
    this.lines().reduce((sum, l) => sum + (l.overridePrice ?? l.item.price) * l.qty, 0),
  );

  /** variantId → qty in cart, for tile selection rings and badges. */
  readonly inCartQty = computed(() => {
    const map = new Map<string, number>();
    for (const l of this.lines()) {
      map.set(l.item.variantId, (map.get(l.item.variantId) ?? 0) + l.qty);
    }
    return map;
  });

  /**
   * Cash presets: exact total, then the next denomination ≥ total.
   * Malagasy Ariary banknotes/coins: 100, 200, 500, 1000, 2000, 5000,
   * 10000, 20000 Ar (other currencies keep round multiples).
   */
  readonly quickCash = computed<number[]>(() => {
    const total = this.provisionalTotal();
    if (total <= 0) return [];
    const cur = (this.config.current()?.currency ?? 'EUR').toUpperCase();
    const ariary = cur === 'MGA' || cur === 'ARI';
    const out = new Set<number>([ariary ? Math.ceil(total) : Math.ceil(total * 100) / 100]);
    for (const step of ariary
      ? [100, 200, 500, 1000, 2000, 5000, 10000, 20000]
      : [5, 10, 20, 50, 100]) {
      const v = Math.ceil(total / step) * step;
      if (v > total) out.add(v);
    }
    return [...out].sort((a, b) => a - b);
  });

  readonly changeDue = computed(() => {
    const received = this.cashReceived();
    if (received == null) return 0;
    return Math.max(0, received - this.provisionalTotal());
  });

  canOverride(): boolean {
    return this.auth.hasAnyRole('ADMIN', 'MANAGER');
  }

  constructor() {
    this.catalogApi.categories().subscribe({ next: (v) => this.categories.set(v) });
    this.reload();

    // Focal motion — acknowledge cart changes. Runs after the view renders
    // whenever lastCartChange changes; reduced motion collapses durations.
    afterRenderEffect((onCleanup) => {
      const change = this.lastCartChange();
      if (!change || prefersReducedMotion()) return;
      const root = this.host.nativeElement;
      onCleanup(() => {});

      const pill = root.querySelector<HTMLElement>('#cart-panel .cart-count-pill');
      if (change.type !== 'remove') {
        bump(pill, 'scale', 1.28, 0.14);
      }
      const line = root.querySelector<HTMLElement>(`[data-line="${change.variantId}"]`);
      if (line && (change.type === 'add' || change.type === 'inc')) {
        gsap.fromTo(
          line,
          { autoAlpha: 0, y: 8, scale: 0.96 },
          { autoAlpha: 1, y: 0, scale: 1, duration: 0.28, ease: 'back.out(1.6)', clearProps: 'transform,opacity,visibility', overwrite: 'auto' },
        );
      }
      const badge = root.querySelector<HTMLElement>('.tile-selected .cart-qty-badge');
      if (badge && (change.type === 'add' || change.type === 'inc')) {
        bump(badge, 'scale', 1.3, 0.16);
      }
      bump(root.querySelector<HTMLElement>('[data-total]'), 'scale', 1.05, 0.18);
    });

    // Success takeover: panel settles, then the check draws itself.
    afterRenderEffect((onCleanup) => {
      const sale = this.doneSale();
      if (!sale || prefersReducedMotion()) return;
      const root = this.host.nativeElement;
      const panel = root.querySelector<HTMLElement>('[data-success]');
      const check = root.querySelector<SVGPathElement>('.check-path');
      if (!panel) return;
      const tl = gsap.timeline({ overwrite: 'auto' });
      tl.fromTo(
        panel,
        { autoAlpha: 0, y: 14, scale: 0.96 },
        { autoAlpha: 1, y: 0, scale: 1, duration: 0.42, ease: 'power3.out', clearProps: 'transform,opacity,visibility' },
      );
      if (check) {
        tl.fromTo(
          check,
          { strokeDashoffset: 34 },
          { strokeDashoffset: 0, duration: 0.4, ease: 'power2.inOut' },
          '-=0.15',
        );
      }
      onCleanup(() => tl.kill());
    });
  }

  reload(): void {
    const v = this.searchForm.getRawValue();
    this.api.catalog(
      { search: v.search || undefined, categoryId: v.categoryId || undefined },
      { page: this.page(), size: 12 },
    ).subscribe({
      next: (res) => {
        this.catalog.set(res.items);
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

  resetSearch(): void {
    this.searchForm.reset({ search: '', categoryId: '' });
    this.page.set(0);
    this.reload();
  }

  addToCart(item: InventoryItemView): void {
    // Starting a new sale while the success takeover is showing closes it.
    if (this.doneSale()) {
      this.doneSale.set(null);
    }
    const existing = this.lines().find((l) => l.item.variantId === item.variantId);
    if (existing) {
      this.incQty(existing);
    } else {
      if (item.stockQuantity < 1) {
        this.toast.info('Article en rupture de stock');
        return;
      }
      this.lines.update((arr) => [...arr, { item, qty: 1 }]);
      this.lastCartChange.set({ variantId: item.variantId, type: 'add' });
      this.persistCart();
    }
  }

  incQty(line: CartLine): void {
    if (line.qty >= line.item.stockQuantity) {
      this.toast.info('Stock maximum atteint');
      return;
    }
    this.lines.update((arr) =>
      arr.map((l) => (l.item.variantId === line.item.variantId ? { ...l, qty: l.qty + 1 } : l)),
    );
    this.lastCartChange.set({ variantId: line.item.variantId, type: 'inc' });
    this.persistCart();
  }

  decQty(line: CartLine): void {
    if (line.qty <= 1) return;
    this.lines.update((arr) =>
      arr.map((l) => (l.item.variantId === line.item.variantId ? { ...l, qty: l.qty - 1 } : l)),
    );
    this.lastCartChange.set({ variantId: line.item.variantId, type: 'dec' });
    this.persistCart();
  }

  removeLine(variantId: string): void {
    this.lines.update((arr) => arr.filter((l) => l.item.variantId !== variantId));
    this.lastCartChange.set({ variantId, type: 'remove' });
    this.persistCart();
  }

  setPrice(variantId: string, price: number): void {
    this.lines.update((arr) =>
      arr.map((l) =>
        l.item.variantId === variantId
          ? { ...l, overridePrice: Number.isFinite(price) && price > 0 ? price : undefined }
          : l,
      ),
    );
    // Keep the imposed price across a mid-shift refresh, and let the cart
    // total (computed from `lines`) pick it up on the same keystroke.
    this.persistCart();
  }

  setCash(amount: number): void {
    this.payForm.patchValue({ cashReceived: amount });
  }

  scrollToCart(): void {
    this.host.nativeElement.querySelector('#cart-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async clearCart(): Promise<void> {
    const count = this.lines().reduce((sum, line) => sum + line.qty, 0);
    if (count === 0) return;
    const ok = await this.confirm.open({
      title: 'Vider le panier ?',
      message:
        count > 1
          ? `Les ${count} articles du panier en cours seront retirés. Le stock n'est pas modifié.`
          : "L'article du panier en cours sera retiré. Le stock n'est pas modifié.",
      confirmLabel: 'Vider le panier',
      danger: true,
    });
    if (!ok) return;
    this.lines.set([]);
    this.persistCart();
  }

  resetForNext(): void {
    this.lines.set([]);
    this.doneSale.set(null);
    this.lastCartChange.set(null);
    this.payForm.patchValue({ cashReceived: null });
    this.persistCart();
    this.reload();
  }

  async checkout(): Promise<void> {
    if (this.lines().length === 0) return;
    const pv = this.payForm.getRawValue();
    const idempotencyKey = crypto.randomUUID().slice(0, 64);
    this.checkingOut.set(true);
    try {
      const items = this.lines().map((l) => ({
        variantId: l.item.variantId,
        quantity: l.qty,
        ...(l.overridePrice ? { unitPrice: l.overridePrice } : {}),
      }));
      const sale = await firstValue(this.api.checkout({
        items,
        idempotencyKey,
        paymentMethod: pv.paymentMethod,
        cashReceived: pv.paymentMethod === 'CASH' ? pv.cashReceived ?? undefined : undefined,
      }));
      // Success takeover replaces the cart content; the GSAP effect animates it in.
      this.doneSale.set(sale);
      this.lines.set([]); // keep doneSale — the panel reads it
      this.persistCart();
    } catch (err: unknown) {
      if (err && typeof err === 'object' && (err as { errorCode?: string }).errorCode === 'STOCK_CHANGED_WHILE_CHECKOUT') {
        this.toast.error('Le stock a changé pendant la vente. Quantités rafraîchies — vérifiez puis réessayez.');
        this.reload();
      } else {
        this.toast.error(err && typeof err === 'object' && 'message' in err ? String((err as { message?: string }).message) : "Échec de l'encaissement");
      }
    } finally {
      this.checkingOut.set(false);
    }
  }

  printReceipt(): void {
    const sale = this.doneSale();
    if (!sale) return;
    // Same-origin cookie auth — <a> download and window print both work.
    const win = window.open(this.api.receiptUrl(sale.id), '_blank', 'width=420,height=620');
    win?.focus();
  }

  private persistCart(): void {
    // Cart lives in sessionStorage so a refresh/expiry mid-shift does not lose it.
    try {
      const snapshot = this.lines().map((l) => ({ variantId: l.item.variantId, qty: l.qty, overridePrice: l.overridePrice }));
      sessionStorage.setItem('pos-cart', JSON.stringify(snapshot));
    } catch {
      // best-effort only
    }
  }
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Small pop feedback on a scoped element; silently skips missing nodes. */
function bump(el: HTMLElement | SVGElement | null, prop: 'scale', to: number, duration: number): void {
  if (!el || prefersReducedMotion()) return;
  gsap.fromTo(
    el,
    { [prop]: 1 },
    { [prop]: to, duration, yoyo: true, repeat: 1, ease: 'power1.inOut', overwrite: 'auto', transformOrigin: '50% 50%' },
  );
}

import { firstValueFrom } from 'rxjs';
function firstValue<T>(obs: import('rxjs').Observable<T>): Promise<T> {
  return firstValueFrom(obs);
}
