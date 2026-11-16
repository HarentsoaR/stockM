import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ProductListPage } from './product-list.page';
import { InventoryTable } from '../inventory/inventory.page';
import { MovementJournal } from '../inventory/movements.page';

type StockTab = 'produits' | 'stock' | 'mouvements';

/**
 * « Produits & stock » — the single page replacing the former Products and
 * Inventory pages (same data domain, two pages was a training burden).
 * Three tabs: products (catalogue + création), stock (per-variant table
 * with entrée / ajustement / historique), movements (immutable journal).
 * The active tab is mirrored in the `?tab=` query param so deep links and
 * the old /inventory/movements bookmark map to the right view.
 */
@Component({
  selector: 'app-products-stock',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProductListPage, InventoryTable, MovementJournal],
  styles: `
    /* Tab bar: quiet pills on a hairline, active = house green underline.
       Underline (not pill fill) keeps the spatial metaphor "same page,
       different section". */
    .tab-btn {
      padding: 10px 16px;
      margin-bottom: -1px;
      border: none;
      background: transparent;
      border-bottom: 2px solid transparent;
      border-radius: 0;
      color: var(--color-ink-muted);
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
      transition: color 0.15s ease, border-color 0.15s ease;
    }
    .tab-btn:hover { color: var(--color-ink); }
    .tab-btn--active {
      color: var(--color-house);
      border-bottom-color: var(--color-house);
      font-weight: 600;
    }
  `,
  template: `
    <div>
      <h1 class="type-display m-0 text-[28px] text-ink">Produits & stock</h1>
      <p class="mt-1 mb-0 text-sm text-ink-subtle">Catalogue et niveaux de stock au même endroit — simple, clair, rapide.</p>
    </div>

    <div class="mt-4 flex flex-wrap gap-1 border-b border-hairline" role="tablist" aria-label="Sections Produits & stock">
      <button type="button" role="tab" class="tab-btn"
              [class.tab-btn--active]="tab() === 'produits'"
              [attr.aria-selected]="tab() === 'produits'"
              (click)="setTab('produits')">Produits</button>
      <button type="button" role="tab" class="tab-btn"
              [class.tab-btn--active]="tab() === 'stock'"
              [attr.aria-selected]="tab() === 'stock'"
              (click)="setTab('stock')">Stock par article</button>
      <button type="button" role="tab" class="tab-btn"
              [class.tab-btn--active]="tab() === 'mouvements'"
              [attr.aria-selected]="tab() === 'mouvements'"
              (click)="setTab('mouvements')">Mouvements</button>
    </div>

    <div class="mt-4">
      @switch (tab()) {
        @case ('stock') { <app-inventory-table /> }
        @case ('mouvements') { <app-movement-journal /> }
        @default { <app-product-list /> }
      }
    </div>
  `,
})
export class ProductsStockPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly tab = signal<StockTab>('produits');

  constructor() {
    const requested = this.route.snapshot.queryParamMap.get('tab');
    if (requested === 'stock' || requested === 'mouvements') {
      this.tab.set(requested);
    }
  }

  setTab(tab: StockTab): void {
    this.tab.set(tab);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
    });
  }
}
