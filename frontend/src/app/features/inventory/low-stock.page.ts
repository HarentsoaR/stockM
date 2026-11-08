import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { InventoryApi } from '../../core/services/inventory.api';
import { SettingsApi } from '../../core/services/settings.api';
import { ConfigStore } from '../../core/services/config.store';
import { InventoryItemView } from '../../core/models/inventory';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { ProductsApi } from '../../core/services/products.api';

@Component({
  selector: 'app-low-stock',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, MoneyPipe],
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="type-display m-0 text-[28px] text-ink">Stock faible</h1>
        <p class="mt-1 mb-0 text-sm text-ink-subtle">
          Seuil : {{ threshold() }} (réglable dans Paramètres, ADMIN).
        </p>
      </div>
      <a routerLink="/inventory" class="back-link">← Inventaire</a>
    </div>

    <section class="card mt-4 p-4">
      <form [formGroup]="form" class="flex flex-wrap items-end gap-3" (ngSubmit)="reload()">
        <label class="grid gap-1 text-[13px] text-ink-muted">Seuil
          <input formControlName="threshold" type="number" min="0" class="login-input w-32" />
        </label>
        <button class="login-cta px-4 py-2 text-sm" type="submit">Filtrer</button>
      </form>

      <div class="mt-4 overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="text-left text-[12px] text-ink-tertiary">
              <th class="py-2 pr-2"></th><th class="py-2 pr-3">Produit</th><th class="py-2 pr-3">Réf.</th>
              <th class="py-2 pr-3">Couleur / Taille</th><th class="py-2 pr-3">Stock</th><th class="py-2 pr-3">Prix</th>
            </tr>
          </thead>
          <tbody>
            @for (item of items(); track item.variantId) {
              <tr class="border-t border-hairline" style="border-left: 3px solid var(--color-danger);">
                <td class="py-2 pr-2">
                  @if (item.imagePath) {
                    <img [src]="productsApi.imageUrl(item.productId)" class="h-10 w-10 rounded object-cover" alt="" />
                  } @else {
                    <span class="block h-10 w-10 rounded border border-hairline bg-surface-2"></span>
                  }
                </td>
                <td class="py-2 pr-3"><strong class="text-ink">{{ item.productName }}</strong><div class="text-[12px] text-ink-tertiary">{{ item.categoryName }} / {{ item.modelName }}</div></td>
                <td class="py-2 pr-3 font-mono-refs">{{ item.reference }}</td>
                <td class="py-2 pr-3 text-ink-muted">{{ item.colorName || '—' }} / {{ item.sizeLabel || '—' }}</td>
                <td class="py-2 pr-3"><span class="status-badge">{{ item.stockQuantity }}</span></td>
                <td class="py-2 pr-3 text-ink-muted">{{ item.price | appMoney }}</td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="py-8 text-center text-ink-tertiary">Aucun article sous le seuil.</td></tr>
            }
          </tbody>
        </table>
      </div>

      @if (totalPages() > 1) {
        <div class="flex items-center gap-2 pt-4">
          <button type="button" class="page-btn" [disabled]="page() === 0" (click)="goToPage(page() - 1)">← Précédent</button>
          <span class="text-[12px] text-ink-tertiary">{{ page() + 1 }} / {{ totalPages() }} — {{ totalElements() }} résultat(s)</span>
          <button type="button" class="page-btn" [disabled]="page() >= totalPages() - 1" (click)="goToPage(page() + 1)">Suivant →</button>
        </div>
      }
    </section>
  `,
})
export class LowStockPage {
  private readonly api = inject(InventoryApi);
  private readonly settingsApi = inject(SettingsApi);
  readonly productsApi = inject(ProductsApi);
  readonly config = inject(ConfigStore);
  private readonly fb = inject(FormBuilder);

  readonly items = signal<InventoryItemView[]>([]);
  readonly threshold = signal<number | string>('—');
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);

  readonly form = this.fb.nonNullable.group({
    threshold: [null as number | null],
  });

  constructor() {
    // ConfigView does not expose lowStockThreshold; load it from Settings (ADMIN) when available.
    this.settingsApi.getSettings().subscribe({
      next: (s) => this.threshold.set(s.lowStockThreshold),
      error: () => {},
    });
    this.reload();
  }

  reload(): void {
    const t = this.form.getRawValue().threshold;
    this.api.lowStock(t ?? undefined, { page: this.page(), size: 20 }).subscribe({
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
}
