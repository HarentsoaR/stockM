import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { InventoryTable } from '../inventory/inventory.page';
import { MovementJournal } from '../inventory/movements.page';

type StockTab = 'catalogue' | 'mouvements';

/**
 * « Catalogue & stock » — one page for the whole article lifecycle: create
 * a product with its first variant and initial quantity, add variants,
 * manage stock per variant, and read the immutable movement journal.
 *
 * The former « Produits » tab was merged into « Catalogue » (one list,
 * grouped by product) because creating a product then hunting for its
 * stock in another tab was the main training burden. The active tab is
 * mirrored in `?tab=` so deep links keep working.
 */
@Component({
  selector: 'app-products-stock',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [InventoryTable, MovementJournal],
  styles: `
    /* Tab bar: quiet labels on a hairline, active = brand underline.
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
      font-family: var(--font-text);
      font-size: 14px;
      font-weight: 600;
      letter-spacing: var(--tracking-brand);
      cursor: pointer;
      transition: color 0.15s ease, border-color 0.15s ease;
    }
    .tab-btn:hover { color: var(--color-ink); }
    .tab-btn--active {
      color: var(--color-primary);
      border-bottom-color: var(--color-primary);
      font-weight: 700;
    }
  `,
  template: `
    <div>
      <h1 class="type-display m-0 text-[28px] text-ink">Catalogue & stock</h1>
      <p class="mt-1 mb-0 text-sm text-ink-subtle">Produits, variantes et niveaux de stock, au même endroit.</p>
    </div>

    <div class="mt-4 flex flex-wrap gap-1 border-b border-hairline" role="tablist" aria-label="Sections Catalogue et stock">
      <button type="button" role="tab" class="tab-btn"
              [class.tab-btn--active]="tab() === 'catalogue'"
              [attr.aria-selected]="tab() === 'catalogue'"
              (click)="setTab('catalogue')">Catalogue</button>
      <button type="button" role="tab" class="tab-btn"
              [class.tab-btn--active]="tab() === 'mouvements'"
              [attr.aria-selected]="tab() === 'mouvements'"
              (click)="setTab('mouvements')">Mouvements</button>
    </div>

    <div class="mt-4">
      @switch (tab()) {
        @case ('mouvements') { <app-movement-journal /> }
        @default { <app-inventory-table /> }
      }
    </div>
  `,
})
export class ProductsStockPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly tab = signal<StockTab>('catalogue');

  constructor() {
    const requested = this.route.snapshot.queryParamMap.get('tab');
    // Legacy deep links (products / stock tabs) now land on the catalogue.
    if (requested === 'mouvements') {
      this.tab.set('mouvements');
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
