import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewChild,
  afterRenderEffect,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { InventoryApi } from '../../core/services/inventory.api';
import { CatalogDataApi, ProductsApi } from '../../core/services/products.api';
import { ConfigStore } from '../../core/services/config.store';
import { ToastService } from '../../core/services/toast.service';
import { InventoryItemView } from '../../core/models/inventory';
import {
  CategoryView,
  ColorView,
  ModelView,
  ProductView,
  SizeSystem,
  SizeView,
} from '../../core/models/catalog';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { Paginator } from '../../shared/pagination';
import { AuthStore } from '../../core/services/auth.store';
import { prefersReducedMotion, revealPanel } from '../../shared/motion';
import { movementDirectionLabel, movementTypeLabel } from '../../shared/labels';

/** One product with every loaded variant — the catalogue is grouped. */
interface ProductGroup {
  productId: string;
  productName: string;
  categoryName: string;
  modelName: string;
  imagePath: string;
  variants: InventoryItemView[];
  totalStock: number;
  minPrice: number;
  maxPrice: number;
}

/**
 * Combined catalogue + stock manager (tab « Catalogue » of the Products &
 * stock page). One row per product, its variants nested underneath, so the
 * whole lifecycle — create the product, add a variant, set the initial
 * quantity, then entry / adjustment / history — happens in one place.
 *
 * The former « Produits » tab is gone; product creation now ships with its
 * first variant and optional initial stock in a single pass.
 */
@Component({
  selector: 'app-inventory-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatSelectModule, MoneyPipe, Paginator],
  styles: `
    tbody tr { transition: background 0.15s ease; }
    .group-row { background: var(--color-surface-2); }
    .group-row td { padding-top: 10px; padding-bottom: 10px; }
    .variant-row:hover { background: var(--color-surface-2); }
    .variant-row td:first-child { position: relative; }
    .variant-row td:first-child::before {
      content: '';
      position: absolute;
      left: 14px;
      top: 0;
      bottom: 0;
      width: 2px;
      background: var(--color-hairline);
    }
    .group-title { font-weight: 700; color: var(--color-ink); text-decoration: none; }
    .group-title:hover { text-decoration: underline; }
    fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
    legend {
      padding: 0;
      margin-bottom: 8px;
      font-family: var(--font-display);
      font-size: 15px;
      font-weight: 600;
      color: var(--color-ink);
    }
  `,
  template: `
    <!-- Create: product + image + first variant + initial stock, one pass -->
    @if (showCreate()) {
      <section data-create class="card mb-4 scroll-mt-24 p-4">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="m-0 text-base text-ink">Nouveau produit</h2>
          <p class="m-0 text-[13px] text-ink-tertiary">
            Produit, première variante et stock initial en une seule étape.
          </p>
        </div>

        <div class="mt-4 grid gap-5 lg:grid-cols-2">
          <form [formGroup]="createForm">
          <fieldset class="grid gap-3">
            <legend>Produit</legend>
            <label class="grid gap-1 text-[13px] text-ink-muted">Catégorie *
              <mat-select formControlName="categoryId" panelClass="dark-panel" (selectionChange)="onCreateCategory()">
                @for (c of categories(); track c.id) {
                  <mat-option [value]="c.id">{{ c.name }} ({{ c.code }})</mat-option>
                }
              </mat-select>
            </label>
            <label class="grid gap-1 text-[13px] text-ink-muted">Modèle *
              <mat-select formControlName="modelId" panelClass="dark-panel">
                @for (m of createModels(); track m.id) {
                  <mat-option [value]="m.id">{{ m.name }}</mat-option>
                }
              </mat-select>
            </label>
            <label class="grid gap-1 text-[13px] text-ink-muted">Nom (1–160) *
              <input formControlName="name" class="login-input" placeholder="Ex. T-shirt oversize" />
            </label>
            <label class="grid gap-1 text-[13px] text-ink-muted">Description (max 500)
              <input formControlName="description" class="login-input" />
            </label>

            <div class="flex flex-wrap items-center gap-3">
              @if (createPreview(); as preview) {
                <img [src]="preview" class="h-16 w-16 rounded-lg border border-hairline object-cover" alt="Aperçu" />
              } @else {
                <div class="grid h-16 w-16 place-items-center rounded-lg border border-dashed border-hairline-strong text-[11px] text-ink-tertiary">
                  Image
                </div>
              }
              <div class="flex flex-wrap gap-2">
                <button mat-stroked-button type="button" (click)="createFile.click()">Choisir une image</button>
                @if (createImage()) {
                  <button mat-button type="button" (click)="clearCreateImage()">Retirer</button>
                }
              </div>
              <span class="text-[12px] text-ink-tertiary">JPG, PNG ou WebP — 5 Mo max</span>
            </div>
            <input #createFile type="file" class="hidden" accept="image/jpeg,image/png,image/webp" (change)="onCreateImage($event)" />
          </fieldset>
          </form>

          <form [formGroup]="firstVariantForm" (keydown.enter)="createProduct()">
          <fieldset class="grid gap-3">
            <legend>Première variante</legend>
            <label class="grid gap-1 text-[13px] text-ink-muted">Couleur
              <select formControlName="colorId" class="login-input">
                <option value="">—</option>
                @for (c of colors(); track c.id) {
                  <option [value]="c.id">{{ c.name }}</option>
                }
              </select>
            </label>
            <label class="grid gap-1 text-[13px] text-ink-muted">Taille {{ createSizeHint() }}
              <select formControlName="sizeId" class="login-input">
                <option value="">—</option>
                @for (s of createSizes(); track s.id) {
                  <option [value]="s.id">{{ s.label }}</option>
                }
              </select>
            </label>
            <label class="grid gap-1 text-[13px] text-ink-muted">Référence (unique, 1–80) *
              <input formControlName="reference" class="login-input" />
            </label>
            <label class="grid gap-1 text-[13px] text-ink-muted">Prix (≥ 0) *
              <input formControlName="price" type="number" min="0" step="0.01" class="login-input" />
            </label>
            <label class="grid gap-1 text-[13px] text-ink-muted">Stock initial (optionnel)
              <input formControlName="quantity" type="number" min="0" class="login-input" placeholder="0" />
            </label>
          </fieldset>
          </form>
        </div>

        <div class="mt-4 flex flex-wrap gap-2">
          <button type="button" class="login-cta px-4 py-2 text-sm" [disabled]="creating()" (click)="createProduct()">
            {{ creating() ? 'Création…' : 'Créer le produit' }}
          </button>
          <button type="button" mat-button (click)="cancelCreate()">Annuler</button>
        </div>
      </section>
    }

    <section class="card p-4">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <p class="m-0 text-sm text-ink-subtle">
          Un produit par bloc, ses variantes et leur stock juste en dessous.
        </p>
        <button type="button" class="login-cta px-4 py-2 text-sm" (click)="toggleCreate()">
          {{ showCreate() ? 'Fermer' : 'Nouveau produit' }}
        </button>
      </div>

      <form [formGroup]="filterForm" class="mt-5 grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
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
        <div class="flex flex-wrap items-center gap-x-5 gap-y-2 self-end text-sm text-ink-muted xl:col-span-2">
          <label class="flex items-center gap-2">
            <input type="checkbox" formControlName="lowOnly" (change)="onLowOnlyChange()" /> Stock faible
          </label>
          <label class="flex items-center gap-2">
            <input type="checkbox" formControlName="includeArchived" (change)="reload()" /> Archivés
          </label>
        </div>
      </form>

      <div class="mt-4 overflow-x-auto">
        <table class="w-full min-w-[720px] text-sm">
          <thead>
            <tr class="text-left text-[12px] text-ink-tertiary">
              <th class="w-12 py-2 pl-1 pr-2"></th>
              <th class="py-2 pr-3">Produit / référence</th>
              <th class="py-2 pr-3">Couleur / taille</th>
              <th class="py-2 pr-3">Stock</th>
              <th class="py-2 pr-3">Prix</th>
              <th class="py-2 pr-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            @for (group of groups(); track group.productId) {
              <!-- Product header -->
              <tr class="group-row border-t border-hairline">
                <td class="py-2 pl-1 pr-2">
                  @if (group.imagePath) {
                    <img [src]="productsApi.imageUrl(group.productId, group.imagePath)" class="h-11 w-11 rounded object-cover" alt="" />
                  } @else {
                    <span class="grid h-11 w-11 place-items-center rounded border border-dashed border-hairline-strong text-[10px] text-ink-tertiary">—</span>
                  }
                </td>
                <td class="py-2 pr-3">
                  <a [routerLink]="['/products', group.productId]" class="group-title">{{ group.productName }}</a>
                  <div class="text-[12px] text-ink-tertiary">
                    {{ group.categoryName }} / {{ group.modelName }} ·
                    {{ group.variants.length }} variante{{ group.variants.length > 1 ? 's' : '' }}
                  </div>
                </td>
                <td class="py-2 pr-3"></td>
                <td class="py-2 pr-3">
                  <span class="status-badge">{{ group.totalStock }}</span>
                </td>
                <td class="py-2 pr-3 text-ink-muted">
                  @if (group.minPrice === group.maxPrice) {
                    {{ group.minPrice | appMoney }}
                  } @else {
                    {{ group.minPrice | appMoney }} – {{ group.maxPrice | appMoney }}
                  }
                </td>
                <td class="py-2 pr-3">
                  <div class="flex flex-wrap gap-1">
                    @if (canWrite()) {
                      <button mat-button (click)="openAdd(group)">
                        {{ addTarget() === group.productId ? 'Fermer' : 'Ajouter une variante' }}
                      </button>
                      <button mat-button (click)="pickGroupImage(group.productId)">Image</button>
                    }
                    <a mat-button [routerLink]="['/products', group.productId]">Fiche</a>
                  </div>
                </td>
              </tr>

              <!-- Add-variant form for this product -->
              @if (addTarget() === group.productId) {
                <tr data-add-variant>
                  <td colspan="6" class="pb-3 pt-1">
                    <form [formGroup]="addForm" (ngSubmit)="submitAdd(group)" class="grid gap-3 rounded-lg border border-hairline bg-surface-2 p-3 sm:grid-cols-3 xl:grid-cols-6">
                      <label class="grid gap-1 text-[13px] text-ink-muted">Couleur
                        <select formControlName="colorId" class="login-input">
                          <option value="">—</option>
                          @for (c of colors(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
                        </select>
                      </label>
                      <label class="grid gap-1 text-[13px] text-ink-muted">Taille {{ addSizeHint() }}
                        <select formControlName="sizeId" class="login-input">
                          <option value="">—</option>
                          @for (s of addSizes(); track s.id) { <option [value]="s.id">{{ s.label }}</option> }
                        </select>
                      </label>
                      <label class="grid gap-1 text-[13px] text-ink-muted">Référence *
                        <input formControlName="reference" class="login-input" />
                      </label>
                      <label class="grid gap-1 text-[13px] text-ink-muted">Prix *
                        <input formControlName="price" type="number" min="0" step="0.01" class="login-input" />
                      </label>
                      <label class="grid gap-1 text-[13px] text-ink-muted">Stock initial
                        <input formControlName="quantity" type="number" min="0" class="login-input" placeholder="0" />
                      </label>
                      <div class="flex items-end gap-1">
                        <button type="submit" mat-flat-button class="login-cta" [disabled]="savingVariant()">Créer</button>
                        <button type="button" mat-button (click)="addTarget.set(null)">Annuler</button>
                      </div>
                    </form>
                  </td>
                </tr>
              }

              <!-- Variants -->
              @for (item of group.variants; track item.variantId) {
                <tr class="variant-row border-t border-hairline" [class.opacity-60]="!item.isActive">
                  <td class="py-2 pl-1 pr-2"></td>
                  <td class="py-2 pr-3">
                    <span class="pl-4 font-mono-refs">{{ item.reference }}</span>
                    @if (!item.isActive) { <span class="ml-2 text-[11px] text-ink-tertiary">archivé</span> }
                  </td>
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
                        <button mat-button (click)="openEdit(item)">Modifier</button>
                      }
                      <button mat-button (click)="openHistory(item)">Historique</button>
                    </div>
                  </td>
                </tr>

                @if (editTarget()?.variantId === item.variantId) {
                  <tr data-edit-variant>
                    <td colspan="6" class="pb-3 pt-1">
                      <form [formGroup]="editForm" (ngSubmit)="saveEdit()" class="grid gap-3 rounded-lg border border-hairline bg-surface-2 p-3 sm:grid-cols-3 xl:grid-cols-6">
                        <label class="grid gap-1 text-[13px] text-ink-muted">Couleur
                          <select formControlName="colorId" class="login-input">
                            <option value="">—</option>
                            @for (c of colors(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
                          </select>
                        </label>
                        <label class="grid gap-1 text-[13px] text-ink-muted">Taille {{ editSizeHint() }}
                          <select formControlName="sizeId" class="login-input">
                            <option value="">—</option>
                            @for (s of editSizes(); track s.id) { <option [value]="s.id">{{ s.label }}</option> }
                          </select>
                        </label>
                        <label class="grid gap-1 text-[13px] text-ink-muted">Référence *
                          <input formControlName="reference" class="login-input" />
                        </label>
                        <label class="grid gap-1 text-[13px] text-ink-muted">Prix *
                          <input formControlName="price" type="number" min="0" step="0.01" class="login-input" />
                        </label>
                        <div class="flex items-end gap-1">
                          <button type="submit" mat-flat-button class="login-cta" [disabled]="savingVariant()">Enregistrer</button>
                          <button type="button" mat-button (click)="editTarget.set(null)">Annuler</button>
                        </div>
                        <div class="flex items-end">
                          <button type="button" mat-button (click)="toggleVariant(item)">
                            {{ item.isActive ? 'Archiver' : 'Restaurer' }}
                          </button>
                        </div>
                      </form>
                    </td>
                  </tr>
                }
              }
            } @empty {
              <tr><td colspan="6" class="py-8 text-center text-ink-tertiary">Aucun article.</td></tr>
            }
          </tbody>
        </table>
      </div>

      <app-paginator
        [page]="page()" [totalPages]="totalPages()" [totalElements]="totalElements()"
        (goPage)="goToPage($event)" />
    </section>

    <input #groupFile type="file" class="hidden" accept="image/jpeg,image/png,image/webp" (change)="onGroupImage($event)" />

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
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthStore);
  private readonly config = inject(ConfigStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  @ViewChild('groupFile') private groupFile?: ElementRef<HTMLInputElement>;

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

  /* ── Creation (product + first variant + initial stock) ─────────────── */
  readonly showCreate = signal(false);
  readonly creating = signal(false);
  readonly createModels = signal<ModelView[]>([]);
  readonly createImage = signal<File | null>(null);
  readonly createPreview = signal<string | null>(null);

  /* ── Add / edit variant ─────────────────────────────────────────────── */
  readonly addTarget = signal<string | null>(null);
  readonly addProduct = signal<ProductView | null>(null);
  readonly editTarget = signal<InventoryItemView | null>(null);
  readonly editProduct = signal<ProductView | null>(null);
  readonly savingVariant = signal(false);
  private readonly imageTarget = signal<string | null>(null);

  readonly filterForm = this.fb.nonNullable.group({
    search: [''],
    categoryId: [''],
    colorId: [''],
    sizeId: [''],
    lowOnly: [false],
    includeArchived: [false],
  });

  readonly createForm = this.fb.nonNullable.group({
    categoryId: [''],
    modelId: [''],
    name: [''],
    description: [''],
  });

  /** First variant bundled with the product creation. */
  readonly firstVariantForm = this.fb.nonNullable.group({
    colorId: [''],
    sizeId: [''],
    reference: [''],
    price: [0],
    quantity: [0],
  });

  readonly addForm = this.fb.nonNullable.group({
    colorId: [''],
    sizeId: [''],
    reference: [''],
    price: [0],
    quantity: [0],
  });

  readonly editForm = this.fb.nonNullable.group({
    colorId: [''],
    sizeId: [''],
    reference: [''],
    price: [0],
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

  /** Loaded rows grouped by product — the catalogue reading order. */
  readonly groups = computed<ProductGroup[]>(() => {
    const map = new Map<string, ProductGroup>();
    for (const item of this.items()) {
      let group = map.get(item.productId);
      if (!group) {
        group = {
          productId: item.productId,
          productName: item.productName,
          categoryName: item.categoryName,
          modelName: item.modelName,
          imagePath: item.imagePath,
          variants: [],
          totalStock: 0,
          minPrice: Number.POSITIVE_INFINITY,
          maxPrice: 0,
        };
        map.set(item.productId, group);
      }
      group.variants.push(item);
      group.totalStock += item.stockQuantity;
      group.minPrice = Math.min(group.minPrice, item.price);
      group.maxPrice = Math.max(group.maxPrice, item.price);
    }
    return [...map.values()];
  });

  /** Sizes available for the category picked in the create form. */
  private readonly createSystem = signal<SizeSystem>('NONE');
  readonly createSizes = computed<SizeView[]>(() => {
    const system = this.createSystem();
    return system !== 'NONE' ? this.allSizes().filter((s) => s.system === system) : [];
  });
  readonly createSizeHint = computed(() => (this.createSystem() === 'NONE' ? '(aucune)' : ''));

  readonly addSizes = computed<SizeView[]>(() => this.sizesFor(this.addProduct()));
  readonly addSizeHint = computed(() => (this.addProduct()?.sizeSystem === 'NONE' ? '(aucune)' : ''));
  readonly editSizes = computed<SizeView[]>(() => this.sizesFor(this.editProduct()));
  readonly editSizeHint = computed(() => (this.editProduct()?.sizeSystem === 'NONE' ? '(aucune)' : ''));

  /** Wire enums → French labels (display only). */
  typeLabel(type: string): string {
    return movementTypeLabel(type);
  }
  directionLabel(direction: string): string {
    return movementDirectionLabel(direction);
  }

  /** Badge colors match the configurable threshold (GET /config, no secret). */
  readonly lowStockThreshold = computed(() => this.config.current()?.lowStockThreshold ?? 3);

  private readonly maxImageBytes = 5 * 1024 * 1024;
  private readonly allowedImageTypes = ['image/jpeg', 'image/png', 'image/webp'];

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
    afterRenderEffect((onCleanup) => {
      if (!this.showCreate()) return;
      onCleanup(() => {});
      const el = this.host.nativeElement.querySelector<HTMLElement>('[data-create]');
      revealPanel(el);
      el?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    });
  }

  private sizesFor(product: ProductView | null): SizeView[] {
    const system = product?.sizeSystem;
    return system && system !== 'NONE' ? this.allSizes().filter((s) => s.system === system) : [];
  }

  private async loadProduct(productId: string): Promise<ProductView | null> {
    try {
      return await firstValueFrom(this.productsApi.get(productId));
    } catch {
      return null;
    }
  }

  /* ── Filtering ──────────────────────────────────────────────────────── */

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

  /* ── Create product + first variant ─────────────────────────────────── */

  toggleCreate(): void {
    if (this.showCreate()) {
      this.cancelCreate();
    } else {
      this.showCreate.set(true);
    }
  }

  cancelCreate(): void {
    this.showCreate.set(false);
    this.clearCreateImage();
    this.createForm.reset({ categoryId: '', modelId: '', name: '', description: '' });
    this.firstVariantForm.reset({ colorId: '', sizeId: '', reference: '', price: 0, quantity: 0 });
    this.createModels.set([]);
  }

  onCreateCategory(): void {
    const categoryId = this.createForm.controls.categoryId.value;
    this.createForm.controls.modelId.setValue('');
    this.firstVariantForm.controls.sizeId.setValue('');
    this.createModels.set([]);
    this.createSystem.set(this.categories().find((c) => c.id === categoryId)?.sizeSystem ?? 'NONE');
    if (!categoryId) return;
    this.catalogApi.models(categoryId).subscribe({
      next: (v) => this.createModels.set(v),
      error: () => {},
    });
  }

  onCreateImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file || !this.validateImage(file)) return;
    this.revokeCreatePreview();
    this.createImage.set(file);
    this.createPreview.set(URL.createObjectURL(file));
  }

  clearCreateImage(): void {
    this.revokeCreatePreview();
    this.createImage.set(null);
    this.createPreview.set(null);
  }

  private revokeCreatePreview(): void {
    const url = this.createPreview();
    if (url) URL.revokeObjectURL(url);
  }

  async createProduct(): Promise<void> {
    const p = this.createForm.getRawValue();
    const v = this.firstVariantForm.getRawValue();
    if (!p.categoryId || !p.modelId || !p.name.trim()) {
      this.toast.info('Catégorie, modèle et nom du produit sont requis.');
      return;
    }
    if (!v.reference.trim() || !(Number(v.price) >= 0)) {
      this.toast.info('Référence et prix de la première variante sont requis.');
      return;
    }

    this.creating.set(true);
    let productId: string | null = null;
    try {
      const product = await firstValueFrom(
        this.productsApi.create({
          categoryId: p.categoryId,
          modelId: p.modelId,
          name: p.name.trim(),
          description: p.description.trim() || null,
        }),
      );
      productId = product.id;

      const image = this.createImage();
      if (image) {
        try {
          await firstValueFrom(this.productsApi.uploadImage(product.id, image));
        } catch {
          this.toast.error("Image non envoyée — ajoutez-la depuis la fiche du produit.");
        }
      }

      const variant = await firstValueFrom(
        this.productsApi.createVariant(product.id, {
          colorId: v.colorId || null,
          sizeId: v.sizeId || null,
          reference: v.reference.trim(),
          price: Number(v.price),
        }),
      );

      const quantity = Math.max(0, Number(v.quantity) || 0);
      if (quantity > 0) {
        await firstValueFrom(
          this.api.stockIn({ variantId: variant.id, movementType: 'INITIAL_ENTRY', quantity }),
        );
      }

      this.toast.success('Produit et première variante créés');
      this.cancelCreate();
      this.page.set(0);
      this.reload();
    } catch (err: unknown) {
      const message = err && typeof err === 'object' && 'message' in err ? String((err as { message?: string }).message) : 'Échec de la création';
      this.toast.error(message);
      // The product may exist without its variant — send the user to its
      // sheet where a variant can be added without losing the record.
      if (productId) void this.router.navigate(['/products', productId]);
    } finally {
      this.creating.set(false);
    }
  }

  /* ── Add / edit variant ─────────────────────────────────────────────── */

  async openAdd(group: ProductGroup): Promise<void> {
    if (this.addTarget() === group.productId) {
      this.addTarget.set(null);
      return;
    }
    this.editTarget.set(null);
    this.addTarget.set(group.productId);
    this.addProduct.set(null);
    this.addForm.reset({ colorId: '', sizeId: '', reference: '', price: 0, quantity: 0 });
    this.addProduct.set(await this.loadProduct(group.productId));
  }

  async submitAdd(group: ProductGroup): Promise<void> {
    const v = this.addForm.getRawValue();
    if (!v.reference.trim() || !(Number(v.price) >= 0)) {
      this.toast.info('Référence et prix sont requis.');
      return;
    }
    this.savingVariant.set(true);
    try {
      const variant = await firstValueFrom(
        this.productsApi.createVariant(group.productId, {
          colorId: v.colorId || null,
          sizeId: v.sizeId || null,
          reference: v.reference.trim(),
          price: Number(v.price),
        }),
      );
      const quantity = Math.max(0, Number(v.quantity) || 0);
      if (quantity > 0) {
        await firstValueFrom(
          this.api.stockIn({ variantId: variant.id, movementType: 'INITIAL_ENTRY', quantity }),
        );
      }
      this.toast.success('Variante ajoutée');
      this.addTarget.set(null);
      this.reload();
    } catch (err: unknown) {
      this.toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message?: string }).message)
          : 'Échec de la création de la variante',
      );
    } finally {
      this.savingVariant.set(false);
    }
  }

  async openEdit(item: InventoryItemView): Promise<void> {
    if (this.editTarget()?.variantId === item.variantId) {
      this.editTarget.set(null);
      return;
    }
    this.addTarget.set(null);
    const product = await this.loadProduct(item.productId);
    this.editProduct.set(product);
    const sizes = this.sizesFor(product);
    this.editForm.reset({
      colorId: this.colors().find((c) => c.name === item.colorName)?.id ?? '',
      sizeId: sizes.find((s) => s.label === item.sizeLabel)?.id ?? '',
      reference: item.reference,
      price: item.price,
    });
    this.editTarget.set(item);
  }

  async saveEdit(): Promise<void> {
    const target = this.editTarget();
    if (!target) return;
    const v = this.editForm.getRawValue();
    if (!v.reference.trim() || !(Number(v.price) >= 0)) {
      this.toast.info('Référence et prix sont requis.');
      return;
    }
    this.savingVariant.set(true);
    try {
      await firstValueFrom(
        this.productsApi.updateVariant(target.variantId, {
          colorId: v.colorId || null,
          sizeId: v.sizeId || null,
          reference: v.reference.trim(),
          price: Number(v.price),
          isActive: target.isActive,
        }),
      );
      this.toast.success('Variante modifiée');
      this.editTarget.set(null);
      this.reload();
    } catch (err: unknown) {
      this.toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message?: string }).message)
          : 'Échec de la modification',
      );
    } finally {
      this.savingVariant.set(false);
    }
  }

  toggleVariant(item: InventoryItemView): void {
    this.productsApi.updateVariant(item.variantId, { isActive: !item.isActive }).subscribe({
      next: () => {
        this.toast.success(item.isActive ? 'Variante archivée' : 'Variante restaurée');
        this.editTarget.set(null);
        this.reload();
      },
      error: () => {},
    });
  }

  /* ── Product image ──────────────────────────────────────────────────── */

  pickGroupImage(productId: string): void {
    this.imageTarget.set(productId);
    this.groupFile?.nativeElement.click();
  }

  async onGroupImage(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    const productId = this.imageTarget();
    this.imageTarget.set(null);
    if (!file || !productId || !this.validateImage(file)) return;
    try {
      await firstValueFrom(this.productsApi.uploadImage(productId, file));
      this.toast.success('Image mise à jour');
      this.reload();
    } catch (err: unknown) {
      this.toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message?: string }).message)
          : "Échec de l'envoi",
      );
    }
  }

  private validateImage(file: File): boolean {
    // Mobile browsers occasionally report an empty MIME type; fall back to
    // the extension. The server still verifies the real magic bytes.
    const looksAllowed =
      this.allowedImageTypes.includes(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!looksAllowed) {
      this.toast.error('Format non supporté. Utilisez JPG, PNG ou WebP.');
      return false;
    }
    if (file.size > this.maxImageBytes) {
      this.toast.error('Image trop lourde : 5 Mo maximum.');
      return false;
    }
    return true;
  }

  /* ── Stock panels ───────────────────────────────────────────────────── */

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
