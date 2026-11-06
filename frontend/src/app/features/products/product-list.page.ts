import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule, ReactiveFormsModule, FormBuilder } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSelectModule } from '@angular/material/select';
import { CatalogDataApi, ProductsApi } from '../../core/services/products.api';
import { ToastService } from '../../core/services/toast.service';
import { ProductSummaryView, CategoryView, ModelView } from '../../core/models/catalog';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { Paginator } from '../../shared/pagination';

@Component({
  selector: 'app-product-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule, ReactiveFormsModule, RouterLink, MatButtonModule, MatDialogModule,
    MatSelectModule, MatCheckboxModule, MoneyPipe, Paginator,
  ],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="type-display m-0 text-[28px] text-ink">Produits</h1>
        <p class="mt-1 mb-0 text-sm text-ink-subtle">Catalogue, variantes, prix et références.</p>
      </div>
      <div class="flex gap-2">
        <a routerLink="/inventory" class="text-sm text-ink-subtle no-underline hover:text-ink">→ Inventaire</a>
        <button class="login-cta px-4 py-2 text-sm" (click)="showCreate.set(!showCreate())">
          {{ showCreate() ? 'Fermer' : 'Nouveau produit' }}
        </button>
      </div>
    </div>

    @if (showCreate()) {
      <section class="card mt-4 p-4">
        <h2 class="m-0 text-base text-ink">Créer un produit</h2>
        <form [formGroup]="createForm" (ngSubmit)="create()" class="mt-3 grid gap-3 sm:grid-cols-2">
          <label class="grid gap-1 text-[13px] text-ink-muted">Catégorie
            <mat-select formControlName="categoryId" panelClass="dark-panel" (selectionChange)="onCategoryChange()">
              @for (c of categories(); track c.id) {
                <mat-option [value]="c.id">{{ c.name }} ({{ c.code }})</mat-option>
              }
            </mat-select>
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted">Modèle
            <mat-select formControlName="modelId" panelClass="dark-panel">
              @for (m of models(); track m.id) {
                <mat-option [value]="m.id">{{ m.name }}</mat-option>
              }
            </mat-select>
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted sm:col-span-2">Nom (1–160)
            <input formControlName="name" class="login-input" placeholder="Ex. T-shirt oversize" />
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted sm:col-span-2">Description (max 500)
            <input formControlName="description" class="login-input" />
          </label>
          <div class="sm:col-span-2">
            <button type="submit" mat-flat-button class="login-cta" [disabled]="createForm.invalid">Créer</button>
          </div>
        </form>
      </section>
    }

    <section class="card mt-4 p-4">
      <form [formGroup]="filterForm" class="grid gap-3 sm:grid-cols-4">
        <label class="grid gap-1 text-[13px] text-ink-muted">Recherche
          <input formControlName="search" class="login-input" placeholder="Nom ou référence" (input)="reload()" />
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Catégorie
          <mat-select formControlName="categoryId" panelClass="dark-panel" (selectionChange)="reload()">
            <mat-option value="">Toutes</mat-option>
            @for (c of categories(); track c.id) {
              <mat-option [value]="c.id">{{ c.name }}</mat-option>
            }
          </mat-select>
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Statut
          <mat-select formControlName="isActive" panelClass="dark-panel" (selectionChange)="reload()">
            <mat-option value="">Tous</mat-option>
            <mat-option value="true">Actifs</mat-option>
            <mat-option value="false">Archivés</mat-option>
          </mat-select>
        </label>
        <div class="flex items-end">
          <button type="button" mat-button (click)="resetFilters()">Réinitialiser</button>
        </div>
      </form>

      <div class="mt-4 overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="text-left text-[12px] text-ink-tertiary">
              <th class="py-2 pr-3">Produit</th>
              <th class="py-2 pr-3">Catégorie / Modèle</th>
              <th class="py-2 pr-3">Variantes</th>
              <th class="py-2 pr-3">Stock total</th>
              <th class="py-2 pr-3">Prix</th>
              <th class="py-2 pr-3">Statut</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (p of items(); track p.id) {
              <tr class="border-t border-hairline">
                <td class="py-3 pr-3">
                  <a [routerLink]="['/products', p.id]" class="text-ink no-underline hover:underline"><strong>{{ p.name }}</strong></a>
                </td>
                <td class="py-3 pr-3 text-ink-muted">{{ p.categoryName }} / {{ p.modelName }}</td>
                <td class="py-3 pr-3">{{ p.variantCount }}</td>
                <td class="py-3 pr-3">{{ p.totalStock }}</td>
                <td class="py-3 pr-3 text-ink-muted">{{ p.minPrice | appMoney }} – {{ p.maxPrice | appMoney }}</td>
                <td class="py-3 pr-3">
                  <span class="status-badge">{{ p.isActive ? 'Actif' : 'Archivé' }}</span>
                </td>
                <td class="py-3">
                  <button mat-button [disabled]="toggling() === p.id" (click)="toggleStatus(p)">
                    {{ p.isActive ? 'Archiver' : 'Restaurer' }}
                  </button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="7" class="py-8 text-center text-ink-tertiary">Aucun produit.</td></tr>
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
export class ProductListPage {
  private readonly api = inject(ProductsApi);
  private readonly catalogApi = inject(CatalogDataApi);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly dialog = inject(MatDialog);

  readonly items = signal<ProductSummaryView[]>([]);
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly categories = signal<CategoryView[]>([]);
  readonly models = signal<ModelView[]>([]);
  readonly showCreate = signal(false);
  readonly toggling = signal<string | null>(null);

  readonly filterForm = this.fb.nonNullable.group({
    search: [''],
    categoryId: [''],
    isActive: [''],
  });

  readonly createForm = this.fb.nonNullable.group({
    categoryId: ['', []],
    modelId: ['', []],
    name: ['', []],
    description: [''],
  });

  constructor() {
    this.loadCatalog();
    this.reload();
  }

  loadCatalog(): void {
    this.catalogApi.categories().subscribe({
      next: (v) => this.categories.set(v),
      error: () => {},
    });
  }

  onCategoryChange(): void {
    const cid = this.createForm.value.categoryId;
    if (!cid) {
      this.models.set([]);
      return;
    }
    this.catalogApi.models(cid).subscribe({
      next: (v) => this.models.set(v),
      error: () => {},
    });
  }

  reload(): void {
    const v = this.filterForm.getRawValue();
    this.api.list(
      {
        search: v.search || undefined,
        categoryId: v.categoryId || undefined,
        isActive: v.isActive === '' ? undefined : v.isActive === 'true',
      },
      { page: this.page(), size: 20, sort: 'name,asc' },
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

  resetFilters(): void {
    this.filterForm.reset({ search: '', categoryId: '', isActive: '' });
    this.page.set(0);
    this.reload();
  }

  toggleStatus(p: ProductSummaryView): void {
    this.toggling.set(p.id);
    this.api.setStatus(p.id, { isActive: !p.isActive }).subscribe({
      next: () => {
        this.toast.success(p.isActive ? 'Produit archivé' : 'Produit restauré');
        this.toggling.set(null);
        this.reload();
      },
      error: (err) => {
        this.toggling.set(null);
        this.toast.error(err?.message ?? 'Échec');
      },
    });
  }

  async create(): Promise<void> {
    if (this.createForm.invalid) return;
    const v = this.createForm.getRawValue();
    this.api.create({ categoryId: v.categoryId, modelId: v.modelId, name: v.name, description: v.description || null }).subscribe({
      next: () => {
        this.toast.success('Produit créé');
        this.showCreate.set(false);
        this.createForm.reset({ categoryId: '', modelId: '', name: '', description: '' });
        this.reload();
      },
      error: (err) => this.toast.error(err?.message ?? 'Échec'),
    });
  }
}
