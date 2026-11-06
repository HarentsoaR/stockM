import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { SalesApi } from '../../core/services/sales.api';
import { ProductsApi, CatalogDataApi } from '../../core/services/products.api';
import { ToastService } from '../../core/services/toast.service';
import { InventoryItemView } from '../../core/models/inventory';
import { CategoryView } from '../../core/models/catalog';
import { PaymentMethod, SaleView } from '../../core/models/sales';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { Paginator } from '../../shared/pagination';
import { AuthStore } from '../../core/services/auth.store';

interface CartLine {
  item: InventoryItemView;
  qty: number;
  overridePrice?: number;
}

@Component({
  selector: 'app-pos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatSelectModule, MoneyPipe, Paginator],
  template: `
    <h1 class="type-display m-0 text-[28px] text-ink">Encaissement</h1>
    <p class="mt-1 text-sm text-ink-subtle">
      Les prix et totaux sont recalculés côté serveur. En cas de course sur le stock, la vente est refusée (409).
    </p>

    <div class="mt-4 grid gap-4 lg:grid-cols-[1fr_340px]">
      <!-- CATALOG -->
      <section class="card p-4">
        <form [formGroup]="searchForm" class="grid gap-3 sm:grid-cols-3">
          <label class="grid gap-1 text-[13px] text-ink-muted">Recherche
            <input formControlName="search" class="login-input" placeholder="Produit / référence" (input)="reload()" />
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted">Catégorie
            <mat-select formControlName="categoryId" panelClass="dark-panel" (selectionChange)="reload()">
              <mat-option value="">Toutes</mat-option>
              @for (c of categories(); track c.id) { <mat-option [value]="c.id">{{ c.name }}</mat-option> }
            </mat-select>
          </label>
          <div class="flex items-end"><button type="button" mat-button (click)="resetSearch()">Réinitialiser</button></div>
        </form>

        <div class="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          @for (item of catalog(); track item.variantId) {
            <button
              type="button"
              (click)="addToCart(item)"
              class="card flex flex-col gap-1 p-3 text-left transition hover:border-hairline-strong"
              [attr.aria-label]="'Ajouter ' + item.productName + ' ' + (item.colorName || '') + ' ' + (item.sizeLabel || '')">
              @if (item.imagePath) {
                <img [src]="productsApi.imageUrl(item.productId)" class="h-28 w-full rounded object-cover" alt="" />
              } @else {
                <span class="block h-28 w-full rounded border border-hairline bg-surface-2"></span>
              }
              <span class="text-sm text-ink"><strong>{{ item.productName }}</strong></span>
              <span class="text-[12px] text-ink-tertiary">{{ item.colorName || '—' }} / {{ item.sizeLabel || '—' }} · {{ item.reference }}</span>
              <span class="flex items-center justify-between">
                <span class="text-sm text-ink">{{ item.price | appMoney }}</span>
                <span class="status-badge">Stock {{ item.stockQuantity }}</span>
              </span>
            </button>
          } @empty {
            <p class="text-sm text-ink-tertiary sm:col-span-2 xl:col-span-3">Aucun article vendable.</p>
          }
        </div>

        <app-paginator
          [page]="page()" [totalPages]="totalPages()" [totalElements]="totalElements()"
          (goPage)="goToPage($event)" />
      </section>

      <!-- CART -->
      <aside class="card flex h-fit flex-col gap-3 p-4">
        <h2 class="m-0 text-base text-ink">Panier ({{ lines().length }})</h2>

        @if (lines().length === 0) {
          <p class="text-sm text-ink-tertiary">Cliquez sur un article pour l'ajouter.</p>
        } @else {
          <ul class="grid gap-2">
            @for (line of lines(); track line.item.variantId) {
              <li class="grid gap-1 rounded-md border border-hairline p-2">
                <div class="flex items-start justify-between gap-2">
                  <span class="text-sm text-ink"><strong>{{ line.item.productName }}</strong></span>
                  <button type="button" mat-button (click)="removeLine(line.item.variantId)" aria-label="Retirer">Retirer</button>
                </div>
                <span class="text-[12px] text-ink-tertiary">{{ line.item.colorName || '—' }} / {{ line.item.sizeLabel || '—' }} · {{ line.item.price | appMoney }}</span>
                <div class="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    [max]="line.item.stockQuantity"
                    [value]="line.qty"
                    (change)="setQty(line.item.variantId, $any($event.target).valueAsNumber)"
                    class="login-input w-20"
                    aria-label="Quantité" />
                  <span class="text-sm text-ink-muted">{{ (line.overridePrice ?? line.item.price) * line.qty | appMoney }}</span>
                </div>
                @if (canOverride()) {
                  <input
                    type="number"
                    min="0"
                    step="1"
                    [value]="line.overridePrice ?? ''"
                    (change)="setPrice(line.item.variantId, $any($event.target).valueAsNumber)"
                    class="login-input w-full"
                    placeholder="Prix imposé (optionnel, ≤ prix catalogue)" />
                }
              </li>
            }
          </ul>

          <div class="border-t border-hairline pt-3">
            <div class="flex justify-between text-sm">
              <span class="text-ink-muted">Total provisoire</span>
              <strong class="text-ink">{{ provisionalTotal() | appMoney }}</strong>
            </div>
            <p class="mb-0 mt-1 text-[12px] text-ink-tertiary">À titre indicatif — recalculé par le serveur à l'encaissement.</p>
          </div>

          <form [formGroup]="payForm" (ngSubmit)="checkout()" class="grid gap-2">
            <label class="grid gap-1 text-[13px] text-ink-muted">Paiement
              <mat-select formControlName="paymentMethod" panelClass="dark-panel">
                <mat-option value="CASH">Espèces</mat-option>
                <mat-option value="CARD">Carte</mat-option>
              </mat-select>
            </label>
            @if (payForm.value.paymentMethod === 'CASH') {
              <label class="grid gap-1 text-[13px] text-ink-muted">Montant reçu (≥ {{ provisionalTotal() | appMoney }})
                <input formControlName="cashReceived" type="number" min="0" step="1" class="login-input" />
              </label>
              <span class="text-[13px] text-ink-muted">Monnaie : <strong class="text-ink">{{ changeDue() | appMoney }}</strong></span>
            }
            <button type="submit" mat-flat-button class="login-cta" [disabled]="payForm.invalid || lines().length === 0 || checkingOut()">
              {{ checkingOut() ? 'Encaissement…' : 'Encaisser' }}
            </button>
            <button type="button" mat-button (click)="clearCart()">Vider le panier</button>
          </form>

          @if (doneSale(); as sale) {
            <div class="rounded-md border p-3" style="border-color: var(--color-success);">
              <p class="m-0 text-sm text-ink"><strong>Vente {{ sale.saleNumber }}</strong> — {{ sale.total | appMoney }}</p>
              <div class="mt-2 flex gap-2">
                <button type="button" mat-flat-button class="login-cta" (click)="printReceipt()">Imprimer le reçu (A6)</button>
                <button type="button" mat-button (click)="resetForNext()">Nouvelle vente</button>
              </div>
            </div>
          }
        }
      </aside>
    </div>
  `,
})
export class PosPage {
  private readonly api = inject(SalesApi);
  readonly productsApi = inject(ProductsApi);
  private readonly catalogApi = inject(CatalogDataApi);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthStore);

  readonly catalog = signal<InventoryItemView[]>([]);
  readonly categories = signal<CategoryView[]>([]);
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);

  readonly lines = signal<CartLine[]>([]);
  readonly doneSale = signal<SaleView | null>(null);
  readonly checkingOut = signal(false);

  readonly searchForm = this.fb.nonNullable.group({ search: [''], categoryId: [''] });

  readonly payForm = this.fb.nonNullable.group({
    paymentMethod: ['CASH' as PaymentMethod],
    cashReceived: [null as number | null],
  });

  readonly provisionalTotal = computed(() =>
    this.lines().reduce((sum, l) => sum + (l.overridePrice ?? l.item.price) * l.qty, 0),
  );

  readonly changeDue = computed(() => {
    const received = this.payForm.getRawValue().cashReceived;
    if (received == null) return 0;
    return Math.max(0, received - this.provisionalTotal());
  });

  canOverride(): boolean {
    return this.auth.hasAnyRole('ADMIN', 'MANAGER');
  }

  constructor() {
    this.catalogApi.categories().subscribe({ next: (v) => this.categories.set(v) });
    this.reload();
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
    const existing = this.lines().find((l) => l.item.variantId === item.variantId);
    if (existing) {
      if (existing.qty >= item.stockQuantity) {
        this.toast.info('Stock maximum atteint');
        return;
      }
      this.lines.update((arr) =>
        arr.map((l) => (l.item.variantId === item.variantId ? { ...l, qty: l.qty + 1 } : l)),
      );
    } else {
      this.lines.update((arr) => [...arr, { item, qty: 1 }]);
    }
    this.persistCart();
  }

  removeLine(variantId: string): void {
    this.lines.update((arr) => arr.filter((l) => l.item.variantId !== variantId));
    this.persistCart();
  }

  setQty(variantId: string, qty: number): void {
    if (!Number.isFinite(qty) || qty < 1) {
      this.removeLine(variantId);
      return;
    }
    this.lines.update((arr) =>
      arr.map((l) => (l.item.variantId === variantId ? { ...l, qty } : l)),
    );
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
  }

  clearCart(): void {
    this.lines.set([]);
    this.doneSale.set(null);
    this.persistCart();
  }

  resetForNext(): void {
    this.clearCart();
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
      this.doneSale.set(sale);
      this.toast.success(`Vente ${sale.saleNumber} confirmée`);
      this.clearCart();
      this.reload();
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

import { firstValueFrom } from 'rxjs';
function firstValue<T>(obs: import('rxjs').Observable<T>): Promise<T> {
  return firstValueFrom(obs);
}
