import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { toSignal } from '@angular/core/rxjs-interop';
import { InventoryApi } from '../../core/services/inventory.api';
import { CatalogDataApi, ProductsApi } from '../../core/services/products.api';
import { ConfigStore } from '../../core/services/config.store';
import { ToastService } from '../../core/services/toast.service';
import { InventoryItemView } from '../../core/models/inventory';
import { CategoryView, ColorView, ModelView, SizeSystem, SizeView } from '../../core/models/catalog';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { Paginator } from '../../shared/pagination';
import { AuthStore } from '../../core/services/auth.store';
import { prefersReducedMotion, revealPanel } from '../../shared/motion';
import { movementDirectionLabel, movementTypeLabel } from '../../shared/labels';

/**
 * Embedded stock table (tab « Stock par article » of the Products & stock
 * page). Header lives in the parent — this component is only the filter +
 * table + the three inline action panels (entrée, ajustement, historique).
 */
@Component({
  selector: 'app-inventory-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatSelectModule, MoneyPipe, Paginator],
  styles: `
    /* Row hover — the table is interactive (Entrée/Ajustement), the hover
       confirms the row is the target. */
    tbody tr { transition: background 0.15s ease; }
    tbody tr:hover { background: var(--color-surface-2); }
  `,
  template: `
    <section class="card p-4">
      <form [formGroup]="filterForm" class="grid gap-3 sm:grid-cols-5">
        <label class="grid gap-1 text-[13px] text-ink-muted">Recherche
          <input formControlName="search" class="login-input" placeholder="Produit / référence" (input)="reload()" />
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Catégorie
          <mat-select formControlName="categoryId" panelClass="dark-panel" (selectionChange)="reload()">
            <mat-option value="">Toutes</mat-option>
            @for (c of categories(); track c.id) { <mat-option [value]="c.id">{{ c.name }}</mat-option> }
          </mat-select>
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Couleur
          <mat-select formControlName="colorId" panelClass="dark-panel" (selectionChange)="reload()">
            <mat-option value="">Toutes</mat-option>
            @for (c of colors(); track c.id) { <mat-option [value]="c.id">{{ c.name }}</mat-option> }
          </mat-select>
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Taille
          <mat-select formControlName="sizeId" panelClass="dark-panel" (selectionChange)="reload()">
            <mat-option value="">Toutes</mat-option>
            @for (s of allSizes(); track s.id) { <mat-option [value]="s.id">{{ s.label }} ({{ s.system }})</mat-option> }
          </mat-select>
        </label>
        <div class="flex items-end gap-3">
          <label class="flex items-center gap-2 text-sm text-ink-muted">
            <input type="checkbox" formControlName="lowOnly" (change)="onLowOnlyChange()" /> Stock faible
          </label>
          <label class="flex items-center gap-2 text-sm text-ink-muted">
            <input type="checkbox" formControlName="includeArchived" (change)="reload()" /> Archivés
          </label>
        </div>
      </form>

      <div class="mt-4 overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="text-left text-[12px] text-ink-tertiary">
              <th class="py-2 pr-2"></th><th class="py-2 pr-3">Produit</th><th class="py-2 pr-3">Réf.</th>
              <th class="py-2 pr-3">Couleur / Taille</th><th class="py-2 pr-3">Stock</th><th class="py-2 pr-3">Prix</th>
              <th class="py-2 pr-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            @for (item of items(); track item.variantId) {
              <tr class="border-t border-hairline" [class.opacity-60]="!item.isActive">
                <td class="py-2 pr-2">
                  @if (item.imagePath) {
                    <img [src]="productsApi.imageUrl(item.productId)" class="h-10 w-10 rounded object-cover" alt="" />
                  } @else {
                    <span class="block h-10 w-10 rounded border border-hairline bg-surface-2"></span>
                  }
                </td>
                <td class="py-2 pr-3">
                  <strong class="text-ink">{{ item.productName }}</strong>
                  <div class="text-[12px] text-ink-tertiary">{{ item.categoryName }} / {{ item.modelName }}</div>
                </td>
                <td class="py-2 pr-3 font-mono-refs">{{ item.reference }}</td>
                <td class="py-2 pr-3 text-ink-muted">{{ item.colorName || '—' }} / {{ item.sizeLabel || '—' }}</td>
                <td class="py-2 pr-3">
                  <span
                    class="status-badge"
                    [class.status-badge--danger]="item.stockQuantity === 0"
                    [class.status-badge--warn]="item.stockQuantity > 0 && item.stockQuantity <= lowStockThreshold()"
                    [class.status-badge--success]="item.stockQuantity > lowStockThreshold()">
                    {{ item.stockQuantity }}
                  </span>
                </td>
                <td class="py-2 pr-3 text-ink-muted">{{ item.price | appMoney }}</td>
                <td class="py-2 pr-3">
                  <div class="flex flex-wrap gap-1">
                    @if (canWrite()) {
                      <button mat-button (click)="openStockIn(item)">Entrée</button>
                      <button mat-button (click)="openAdjust(item)">Ajustement</button>
                    }
                    <button mat-button (click)="openHistory(item)">Historique</button>
                  </div>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="7" class="py-8 text-center text-ink-tertiary">Aucun stock.</td></tr>
            }
          </tbody>
        </table>
      </div>

      <app-paginator
        [page]="page()" [totalPages]="totalPages()" [totalElements]="totalElements()"
        (goPage)="goToPage($event)" />
    </section>

    @if (stockInTarget(); as target) {
      <section data-stockin class="card mt-4 p-4 border-l-4" style="border-left-color: var(--color-success);">
        <h2 class="m-0 text-base text-ink">Entrée de stock — {{ target.productName }} ({{ target.reference }})</h2>
        <p class="mt-1 mb-0 text-[13px] text-ink-subtle">
          Marchandise qui rentre (achat fournisseur, entrée initiale). Stock après :
          <strong class="text-ink">{{ stockInPreview()?.from }} → {{ stockInPreview()?.to }}</strong>
        </p>
        <form [formGroup]="stockInForm" (ngSubmit)="submitStockIn()" class="mt-3 grid gap-3 sm:grid-cols-4">
          <label class="grid gap-1 text-[13px] text-ink-muted">Quantité (1–100000)
            <input formControlName="quantity" type="number" min="1" class="login-input" />
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted">Type
            <mat-select formControlName="movementType" panelClass="dark-panel">
              <mat-option value="PURCHASE_ENTRY">Achat fournisseur</mat-option>
              <mat-option value="INITIAL_ENTRY">Entrée initiale</mat-option>
            </mat-select>
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted">Source (optionnel)
            <input formControlName="source" class="login-input" placeholder="Fournisseur…" />
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted">Note (optionnel)
            <input formControlName="note" class="login-input" />
          </label>
          <div class="flex gap-2 sm:col-span-4">
            <button type="submit" mat-flat-button class="login-cta" [disabled]="stockInForm.invalid">Confirmer l'entrée</button>
            <button type="button" mat-button (click)="stockInTarget.set(null)">Annuler</button>
          </div>
        </form>
      </section>
    }

    @if (adjustTarget(); as target) {
      <section data-adjust class="card mt-4 p-4">
        <h2 class="m-0 text-base text-ink">Ajustement de stock — {{ target.productName }} ({{ target.reference }})</h2>
        <p class="mt-1 mb-0 text-[13px] text-ink-subtle">
          Les ventes en caisse déduisent déjà le stock automatiquement ; utilisez un ajustement
          pour corriger une erreur (inventaire, casse, retour). Le motif est enregistré dans le journal.
        </p>
        <p class="mt-1 mb-0 text-[13px] text-ink-subtle">
          Stock après ajustement :
          <strong class="text-ink">{{ adjustPreview()?.from }} → {{ adjustPreview()?.to }}</strong>
        </p>
        <form [formGroup]="adjustForm" (ngSubmit)="submitAdjust()" class="mt-3 grid gap-3 sm:grid-cols-3">
          <label class="grid gap-1 text-[13px] text-ink-muted">Sens
            <mat-select formControlName="movementType" panelClass="dark-panel">
              <mat-option value="MANUAL_INCREASE">Ajouter (+)</mat-option>
              <mat-option value="MANUAL_DECREASE">Retirer (−)</mat-option>
            </mat-select>
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted">Quantité (1–100000)
            <input formControlName="quantity" type="number" min="1" class="login-input" />
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted">Motif * (obligatoire)
            <input formControlName="reason" class="login-input" placeholder="Ex. erreur d'inventaire…" />
          </label>
          <div class="flex gap-2 sm:col-span-3">
            <button type="submit" mat-flat-button class="login-cta" [disabled]="adjustForm.invalid">Confirmer</button>
            <button type="button" mat-button (click)="adjustTarget.set(null)">Annuler</button>
          </div>
        </form>
      </section>
    }

    @if (historyTarget(); as target) {
      <section data-history class="card mt-4 p-4">
        <h2 class="m-0 text-base text-ink">Historique — {{ target.reference }}</h2>
        <ul class="mt-2 divide-y divide-[var(--color-hairline)] text-sm">
          @for (m of movements(); track m.id) {
            <li class="py-2 flex flex-wrap gap-2 justify-between">
              <span>{{ typeLabel(m.movementType) }} · {{ directionLabel(m.direction) }} {{ m.quantity }} → {{ m.resultingQuantity }}</span>
              <span class="text-ink-tertiary text-[12px]">{{ m.createdBy }} · {{ m.reason || '—' }} · {{ m.createdAt }}</span>
            </li>
          } @empty {
            <li class="py-4 text-center text-ink-tertiary">Aucun mouvement.</li>
          }
        </ul>
        <button mat-button class="mt-2" (click)="historyTarget.set(null)">Fermer</button>
      </section>
    }
  `,
})
export class InventoryTable {
  private readonly api = inject(InventoryApi);
  readonly productsApi = inject(ProductsApi);
  private readonly catalogApi = inject(CatalogDataApi);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthStore);
  private readonly config = inject(ConfigStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly items = signal<InventoryItemView[]>([]);
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly categories = signal<CategoryView[]>([]);
  readonly colors = signal<ColorView[]>([]);
  readonly allSizes = signal<SizeView[]>([]);
  readonly stockInTarget = signal<InventoryItemView | null>(null);
  readonly adjustTarget = signal<InventoryItemView | null>(null);
  readonly historyTarget = signal<InventoryItemView | null>(null);
  readonly movements = signal<{ id: string; movementType: string; direction: string; quantity: number; resultingQuantity: number; reason: string; createdBy: string; createdAt: string }[]>([]);

  readonly filterForm = this.fb.nonNullable.group({
    search: [''],
    categoryId: [''],
    colorId: [''],
    sizeId: [''],
    lowOnly: [false],
    includeArchived: [false],
  });

  readonly stockInForm = this.fb.nonNullable.group({
    quantity: [1, []],
    movementType: ['PURCHASE_ENTRY' as 'PURCHASE_ENTRY' | 'INITIAL_ENTRY'],
    source: [''],
    note: [''],
  });

  readonly adjustForm = this.fb.nonNullable.group({
    movementType: ['MANUAL_INCREASE' as 'MANUAL_INCREASE' | 'MANUAL_DECREASE'],
    quantity: [1, []],
    reason: ['', []],
  });

  /** Live form values as signals → drives the resulting-stock previews. */
  private readonly stockInValue = toSignal(this.stockInForm.valueChanges, { initialValue: this.stockInForm.getRawValue() });
  private readonly adjustValue = toSignal(this.adjustForm.valueChanges, { initialValue: this.adjustForm.getRawValue() });

  readonly stockInPreview = computed(() => {
    const t = this.stockInTarget();
    if (!t) return null;
    const q = Math.max(0, Number(this.stockInValue().quantity) || 0);
    return { from: t.stockQuantity, to: t.stockQuantity + q };
  });

  readonly adjustPreview = computed(() => {
    const t = this.adjustTarget();
    if (!t) return null;
    const v = this.adjustValue();
    const q = Math.max(0, Number(v.quantity) || 0);
    const delta = v.movementType === 'MANUAL_DECREASE' ? -q : q;
    return { from: t.stockQuantity, to: Math.max(0, t.stockQuantity + delta) };
  });

  readonly canWrite = computed(() => this.auth.hasAnyRole('ADMIN', 'MANAGER'));

  /** Wire enums → French labels (display only). */
  typeLabel(type: string): string {
    return movementTypeLabel(type);
  }
  directionLabel(direction: string): string {
    return movementDirectionLabel(direction);
  }

  /** Badge colors match the configurable threshold (GET /config, no secret). */
  readonly lowStockThreshold = computed(() => this.config.current()?.lowStockThreshold ?? 3);

  constructor() {
    this.catalogApi.categories().subscribe({ next: (v) => this.categories.set(v) });
    this.catalogApi.colors().subscribe({ next: (v) => this.colors.set(v) });
    this.catalogApi.sizes('CLOTHING').subscribe({ next: (v) => this.allSizes.update((arr) => [...arr, ...v]) });
    this.catalogApi.sizes('SHOE').subscribe({ next: (v) => this.allSizes.update((arr) => [...arr, ...v]) });
    this.reload();

    // Action panels: when one opens, reveal it (GSAP) and bring it into view.
    afterRenderEffect((onCleanup) => {
      const target = this.stockInTarget();
      if (!target) return;
      onCleanup(() => {});
      const el = this.host.nativeElement.querySelector<HTMLElement>('[data-stockin]');
      revealPanel(el);
      el?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
    });
    afterRenderEffect((onCleanup) => {
      const target = this.adjustTarget();
      if (!target) return;
      onCleanup(() => {});
      const el = this.host.nativeElement.querySelector<HTMLElement>('[data-adjust]');
      revealPanel(el);
      el?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
    });
    afterRenderEffect((onCleanup) => {
      const target = this.historyTarget();
      if (!target) return;
      onCleanup(() => {});
      const el = this.host.nativeElement.querySelector<HTMLElement>('[data-history]');
      revealPanel(el);
      el?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
    });
  }

  reload(): void {
    const v = this.filterForm.getRawValue();
    // Low-stock mode uses the dedicated endpoint (threshold comes from config).
    if (v.lowOnly) {
      this.api.lowStock(undefined, { page: this.page(), size: 20 }).subscribe({
        next: (res) => {
          this.items.set(res.items);
          this.page.set(res.page);
          this.totalPages.set(res.totalPages);
          this.totalElements.set(res.totalElements);
        },
        error: () => {},
      });
      return;
    }
    this.api.list(
      {
        search: v.search || undefined,
        categoryId: v.categoryId || undefined,
        colorId: v.colorId || undefined,
        sizeId: v.sizeId || undefined,
        includeArchived: v.includeArchived || undefined,
      },
      { page: this.page(), size: 20, sort: 'productName,asc' },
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

  onLowOnlyChange(): void {
    this.page.set(0);
    this.reload();
  }

  goToPage(p: number): void {
    this.page.set(p);
    this.reload();
  }

  openStockIn(item: InventoryItemView): void {
    this.stockInTarget.set(item);
    this.stockInForm.reset({ quantity: 1, movementType: 'PURCHASE_ENTRY', source: '', note: '' });
  }

  submitStockIn(): void {
    const target = this.stockInTarget();
    if (!target || this.stockInForm.invalid) return;
    const v = this.stockInForm.getRawValue();
    this.api.stockIn({
      variantId: target.variantId,
      movementType: v.movementType,
      quantity: Number(v.quantity),
      source: v.source || null,
      note: v.note || null,
    }).subscribe({
      next: () => {
        this.toast.success('Entrée de stock enregistrée');
        this.stockInTarget.set(null);
        this.reload();
      },
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }

  openAdjust(item: InventoryItemView): void {
    this.adjustTarget.set(item);
    this.adjustForm.reset({ movementType: 'MANUAL_INCREASE', quantity: 1, reason: '' });
  }

  submitAdjust(): void {
    const target = this.adjustTarget();
    if (!target || this.adjustForm.invalid) return;
    const v = this.adjustForm.getRawValue();
    this.api.adjust({
      variantId: target.variantId,
      movementType: v.movementType,
      quantity: Number(v.quantity),
      reason: v.reason.trim(),
    }).subscribe({
      next: () => {
        this.toast.success('Ajustement enregistré');
        this.adjustTarget.set(null);
        this.reload();
      },
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }

  openHistory(item: InventoryItemView): void {
    this.historyTarget.set(item);
    this.api.movementsForVariant(item.variantId, { page: 0, size: 20 }).subscribe({
      next: (res) => this.movements.set(res.items),
      error: () => {},
    });
  }
}
