import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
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

    /* Variant disclosure: a small chevron at the right end of the row.
       Right-pointing when closed, rotates down when the actions open. */
    .row-toggle {
      display: inline-grid;
      place-items: center;
      width: 30px;
      height: 30px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--color-ink-tertiary);
      cursor: pointer;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .row-toggle:hover { background: var(--color-surface-3); color: var(--color-ink); }
    .row-toggle:focus-visible {
      outline: 2px solid var(--color-primary);
      outline-offset: 1px;
    }
    .row-toggle svg { transition: transform 0.18s cubic-bezier(0.22, 0.9, 0.24, 1); }
    .row-toggle[aria-expanded='true'] { color: var(--color-primary); }
    .row-toggle[aria-expanded='true'] svg { transform: rotate(90deg); }

    /* Actions live in the variant row's last cell (same row): they sit in a
       quiet wrapped strip, so the row grows by two short lines, not five. */
    .variant-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0 2px;
      padding: 3px;
      border-radius: 10px;
      background: var(--color-surface-2);
      border: 1px solid var(--color-hairline);
      animation: variant-actions-in 0.16s cubic-bezier(0.22, 0.9, 0.24, 1) both;
    }
    .variant-actions .mat-mdc-button {
      --mdc-text-button-container-height: 32px;
      --mat-text-button-container-height: 32px;
      height: 32px;
      padding: 0 8px;
      font-size: 12.5px;
      white-space: nowrap;
      /* Secondary actions: neutral labels, accent only on hover/focus. */
      color: var(--color-ink-muted);
    }
    .variant-actions .mat-mdc-button:hover,
    .variant-actions .mat-mdc-button:focus-visible {
      color: var(--color-ink);
      background: var(--color-surface-3);
    }
    /* Product rows have no chevron: reserve its width so the prices of the
       header row and the variant rows share one right edge. */
    .price-ghost { display: inline-block; width: 30px; }
    .variant-row--open td { vertical-align: top; }
    @keyframes variant-actions-in {
      from { opacity: 0; transform: translateY(-3px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @media (prefers-reduced-motion: reduce) {
      .row-toggle svg, .variant-actions { transition: none; animation: none; }
    }

    /* ── Tablets & phones: the table reflows into compact product cards ────
       No horizontal scrolling. Every row is its own grid with identical
       track widths, so stock badges and prices line up from the product
       header down to its variants. The action cell spans the full width and
       grows the row in place — same markup as desktop, no duplicate row. */
    @media (max-width: 1023px) {
      table, tbody { display: block; }
      thead { display: none; }
      tbody tr {
        display: grid;
        grid-template-columns: 30px minmax(0, 1fr) 40px 100px;
        column-gap: 6px;
        align-items: center;
        padding: 9px 0;
      }
      tbody tr > td { display: block; padding: 0; }

      .group-row .c-img { grid-column: 1; grid-row: 1; }
      .group-row .c-img img, .group-row .c-img > span { width: 30px; height: 30px; }
      .group-row .c-name { grid-column: 2; grid-row: 1; }
      .group-row .c-stock { grid-column: 3; grid-row: 1; justify-self: end; }
      .group-row .c-actions { grid-column: 4; grid-row: 1; justify-self: end; }
      .group-row .c-color, .group-row .c-price { display: none; }

      .variant-row .c-img, .variant-row .c-color { display: none; }
      .variant-row .c-name { grid-column: 2; grid-row: 1; }
      .variant-row .c-stock { grid-column: 3; grid-row: 1; justify-self: end; }
      .variant-row .c-price { grid-column: 4; grid-row: 1; justify-self: end; }
      .variant-row .c-actions { grid-column: 1 / -1; grid-row: 2; }

      .c-price .row-toggle { width: 26px; height: 26px; border-radius: 7px; }
      .c-price .row-toggle svg { width: 13px; height: 13px; }

      /* Revealed actions: a calm two-column keypad under the variant. */
      .variant-actions {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        max-width: 360px;
        margin-top: 6px;
        padding: 3px;
        animation: none;
      }
      .variant-actions .mat-mdc-button { padding: 0 8px; justify-content: flex-start; }
      .variant-actions .action-archive { grid-column: 1 / -1; }

      /* Inline forms (add variant / edit variant) keep normal block flow. */
      tbody tr.form-row { display: block; padding: 0; }
      tbody tr.form-row > td { display: block; }
      .price-ghost { display: none; }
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

    /* ── Phone sheets ─────────────────────────────────────────────────────
       On desktop the create form and the stock panels stay inline cards.
       On phones they become bottom sheets so they never push the list away
       and a tap on a row opens the form right where the thumb already is. */
    .sheet-close {
      display: grid;
      place-items: center;
      flex: 0 0 auto;
      width: 34px;
      height: 34px;
      border: 1px solid var(--color-hairline-strong);
      border-radius: 50%;
      background: var(--color-surface-1);
      color: var(--color-ink-muted);
      cursor: pointer;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .sheet-close:hover { background: var(--color-surface-3); color: var(--color-ink); }
    .sheet-overlay { display: block; }
    @media (max-width: 767px) {
      .sheet-overlay {
        position: fixed;
        inset: 0;
        z-index: 70;
        display: flex;
        align-items: flex-end;
        background: rgba(0, 18, 38, 0.55);
        backdrop-filter: blur(2px);
      }
      .sheet-panel {
        width: 100%;
        margin: 0 !important;
        max-height: 92dvh;
        overflow-y: auto;
        overscroll-behavior: contain;
        padding-bottom: max(1rem, env(safe-area-inset-bottom));
        border-radius: 18px 18px 0 0 !important;
        animation: sheet-up 0.22s cubic-bezier(0.22, 0.9, 0.24, 1) both;
      }
      @keyframes sheet-up {
        from { opacity: 0; transform: translateY(24px); }
        to { opacity: 1; transform: translateY(0); }
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .sheet-panel { animation: none; }
    }
  `,
  template: `
    <!-- Create: product + image + first variant + initial stock, one pass -->
    @if (showCreate()) {
      <div class="sheet-overlay" (click)="onSheetBackdrop($event, 'create')">
      <section data-create class="card sheet-panel mb-4 scroll-mt-24 p-4">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h2 class="m-0 text-base text-ink">Nouveau produit</h2>
            <p class="mt-1 mb-0 text-[13px] text-ink-tertiary">
              Produit, première variante et stock initial en une seule étape.
            </p>
          </div>
          <button type="button" class="sheet-close" (click)="cancelCreate()" aria-label="Fermer le formulaire">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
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
      </div>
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

      <form [formGroup]="filterForm" class="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <label class="col-span-2 grid gap-1 text-[13px] text-ink-muted sm:col-span-1">Recherche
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
        <div class="col-span-2 flex flex-wrap items-center gap-x-5 gap-y-2 self-end text-sm text-ink-muted xl:col-span-2">
          <label class="flex items-center gap-2">
            <input type="checkbox" formControlName="lowOnly" (change)="onLowOnlyChange()" /> Stock faible
          </label>
          <label class="flex items-center gap-2">
            <input type="checkbox" formControlName="includeArchived" (change)="reload()" /> Archivés
          </label>
        </div>
      </form>

      <div class="mt-4">
        <table class="w-full text-sm">
          <thead>
            <tr class="text-left text-[12px] text-ink-tertiary">
              <th class="w-12 py-2 pl-1 pr-2"><span class="sr-only">Image</span></th>
              <th class="py-2 pr-3">Produit / référence</th>
              <th class="py-2 pr-3">Couleur / taille</th>
              <th class="py-2 pr-3">Stock</th>
              <th class="w-40 py-2 pr-3 text-right">
                <div class="flex items-center justify-end gap-2">
                  <span>Prix</span>
                  <span class="price-ghost" aria-hidden="true"></span>
                </div>
              </th>
              <th class="w-[280px] py-2 pl-1"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            @for (group of groups(); track group.productId) {
              <!-- Product header -->
              <tr class="group-row border-t border-hairline">
                <td class="c-img py-2 pl-1 pr-2">
                  @if (group.imagePath) {
                    <img [src]="productsApi.imageUrl(group.productId, group.imagePath)" class="h-11 w-11 rounded-lg object-cover" alt="" />
                  } @else {
                    <span class="grid h-11 w-11 place-items-center rounded-lg border border-dashed border-hairline-strong text-[10px] text-ink-tertiary">—</span>
                  }
                </td>
                <td class="c-name py-2 pr-2 sm:pr-3">
                  <a [routerLink]="['/products', group.productId]" class="group-title">{{ group.productName }}</a>
                  <div class="text-[12px] text-ink-tertiary">
                    {{ group.categoryName }} / {{ group.modelName }} ·
                    {{ group.variants.length }} variante{{ group.variants.length > 1 ? 's' : '' }}
                  </div>
                </td>
                <td class="c-color py-2 pr-3"></td>
                <td class="c-stock py-2 pr-2 sm:pr-3">
                  <span class="status-badge">{{ group.totalStock }}</span>
                </td>
                <td class="c-price whitespace-nowrap py-2 pr-3 text-right text-ink-muted">
                  <div class="flex items-center justify-end gap-2">
                    <span>
                      @if (group.minPrice === group.maxPrice) {
                        {{ group.minPrice | appMoney }}
                      } @else {
                        {{ group.minPrice | appMoney }} – {{ group.maxPrice | appMoney }}
                      }
                    </span>
                    <span class="price-ghost" aria-hidden="true"></span>
                  </div>
                </td>
                <td class="c-actions py-2 pl-1 text-right">
                  @if (canWrite()) {
                    <span class="lg:hidden">
                      <button type="button" class="row-toggle" (click)="openAdd(group)"
                              [attr.aria-label]="'Ajouter une variante à ' + group.productName"
                              [attr.aria-expanded]="addTarget() === group.productId">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                             stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M12 5v14M5 12h14" />
                        </svg>
                      </button>
                    </span>
                    <span class="hidden whitespace-nowrap lg:inline">
                      <button mat-button (click)="openAdd(group)">
                        {{ addTarget() === group.productId ? 'Fermer' : 'Ajouter une variante' }}
                      </button>
                    </span>
                  }
                </td>
              </tr>

              <!-- Add-variant form for this product -->
              @if (addTarget() === group.productId) {
                <tr class="form-row" data-add-variant>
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
                <tr class="variant-row border-t border-hairline"
                    [class.opacity-60]="!item.isActive"
                    [class.variant-row--open]="expandedVariant() === item.variantId">
                  <td class="c-img py-2 pl-1 pr-2"></td>
                  <td class="c-name py-2 pr-2 sm:pr-3">
                    <span class="font-mono-refs">{{ item.reference }}</span>
                    @if (!item.isActive) { <span class="ml-2 text-[11px] text-ink-tertiary">archivé</span> }
                    <!-- Phones & tablets: colour/size follows the reference
                         instead of owning a column of its own. -->
                    <div class="text-[12px] text-ink-tertiary lg:hidden">
                      {{ item.colorName || '—' }} / {{ item.sizeLabel || '—' }}
                    </div>
                  </td>
                  <td class="c-color py-2 pr-3 text-ink-muted">{{ item.colorName || '—' }} / {{ item.sizeLabel || '—' }}</td>
                  <td class="c-stock py-2 pr-2 sm:pr-3">
                    <span
                      class="status-badge"
                      [class.status-badge--danger]="item.stockQuantity === 0"
                      [class.status-badge--warn]="item.stockQuantity > 0 && item.stockQuantity <= lowStockThreshold()"
                      [class.status-badge--success]="item.stockQuantity > lowStockThreshold()">
                      {{ item.stockQuantity }}
                    </span>
                  </td>
                  <!-- Price cell also carries the disclosure chevron. -->
                  <td class="c-price whitespace-nowrap py-2 pr-3">
                    <div class="flex items-center justify-end gap-2">
                      <span class="text-ink-muted">{{ item.price | appMoney }}</span>
                      <button
                        type="button"
                        class="row-toggle"
                        [attr.aria-expanded]="expandedVariant() === item.variantId"
                        [attr.aria-controls]="'variant-actions-' + item.variantId"
                        [attr.aria-label]="'Actions de la variante ' + item.reference"
                        (click)="toggleVariantActions(item)">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                             stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="m9 18 6-6-6-6" />
                        </svg>
                      </button>
                    </div>
                  </td>
                  <!-- Same-row action cell: the row grows downwards when open. -->
                  <td class="c-actions py-2 pl-1 align-top" [id]="'variant-actions-' + item.variantId">
                    @if (expandedVariant() === item.variantId) {
                      <div class="variant-actions">
                        @if (canWrite()) {
                          <button mat-button (click)="openStockIn(item)">Entrée de stock</button>
                          <button mat-button (click)="openAdjust(item)">Ajustement</button>
                          <button mat-button (click)="openEdit(item)">Modifier</button>
                        }
                        <button mat-button (click)="openHistory(item)">Historique</button>
                        @if (canWrite()) {
                          <button mat-button class="action-archive" (click)="toggleVariant(item)">
                            {{ item.isActive ? 'Archiver' : 'Restaurer' }}
                          </button>
                        }
                      </div>
                    }
                  </td>
                </tr>

                @if (editTarget()?.variantId === item.variantId) {
                  <tr class="form-row" data-edit-variant>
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

    @if (stockInTarget(); as target) {
      <div class="sheet-overlay" (click)="onSheetBackdrop($event, 'stockin')">
      <section data-stockin class="card sheet-panel mt-4 p-4 border-l-4" style="border-left-color: var(--color-success);">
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
      </div>
    }

    @if (adjustTarget(); as target) {
      <div class="sheet-overlay" (click)="onSheetBackdrop($event, 'adjust')">
      <section data-adjust class="card sheet-panel mt-4 p-4">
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
      </div>
    }

    @if (historyTarget(); as target) {
      <div class="sheet-overlay" (click)="onSheetBackdrop($event, 'history')">
      <section data-history class="card sheet-panel mt-4 p-4">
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
      </div>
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
  /** Variant whose action bar is open (one at a time, like an accordion). */
  readonly expandedVariant = signal<string | null>(null);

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

    // On phones the create form and stock panels are fixed bottom sheets,
    // already in view: skip scroll-into-view (CSS runs the entrance).
    const isPhone = () => window.matchMedia('(max-width: 767px)').matches;

    // Action panels: when one opens, reveal it (GSAP) and bring it into view.
    afterRenderEffect((onCleanup) => {
      const target = this.stockInTarget();
      if (!target) return;
      onCleanup(() => {});
      const el = this.host.nativeElement.querySelector<HTMLElement>('[data-stockin]');
      if (isPhone()) return;
      revealPanel(el);
      el?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
    });
    afterRenderEffect((onCleanup) => {
      const target = this.adjustTarget();
      if (!target) return;
      onCleanup(() => {});
      const el = this.host.nativeElement.querySelector<HTMLElement>('[data-adjust]');
      if (isPhone()) return;
      revealPanel(el);
      el?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
    });
    afterRenderEffect((onCleanup) => {
      const target = this.historyTarget();
      if (!target) return;
      onCleanup(() => {});
      const el = this.host.nativeElement.querySelector<HTMLElement>('[data-history]');
      if (isPhone()) return;
      revealPanel(el);
      el?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
    });
    afterRenderEffect((onCleanup) => {
      if (!this.showCreate()) return;
      onCleanup(() => {});
      const el = this.host.nativeElement.querySelector<HTMLElement>('[data-create]');
      if (isPhone()) return;
      revealPanel(el);
      el?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    });

    // Phones: a sheet owns the screen — freeze the page behind it.
    effect((onCleanup) => {
      const open =
        this.showCreate() ||
        this.stockInTarget() !== null ||
        this.adjustTarget() !== null ||
        this.historyTarget() !== null;
      if (typeof document === 'undefined') return;
      document.body.classList.toggle('no-scroll', open && isPhone());
      onCleanup(() => document.body.classList.remove('no-scroll'));
    });
  }

  /** Tap on the dimmed area closes the phone sheet. */
  onSheetBackdrop(event: MouseEvent, sheet: 'create' | 'stockin' | 'adjust' | 'history'): void {
    if (event.target !== event.currentTarget) return;
    if (sheet === 'create') this.cancelCreate();
    else if (sheet === 'stockin') this.stockInTarget.set(null);
    else if (sheet === 'adjust') this.adjustTarget.set(null);
    else this.historyTarget.set(null);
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
    this.expandedVariant.set(null);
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
        this.expandedVariant.set(null);
        this.reload();
      },
      error: () => {},
    });
  }

  /* ── Disclosure of a variant's actions ──────────────────────────────── */

  /** Accordion: opening one variant closes the previous one. */
  toggleVariantActions(item: InventoryItemView): void {
    this.expandedVariant.update((current) =>
      current === item.variantId ? null : item.variantId,
    );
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
    this.expandedVariant.set(null);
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
    this.expandedVariant.set(null);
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
    this.expandedVariant.set(null);
    this.historyTarget.set(item);
    this.api.movementsForVariant(item.variantId, { page: 0, size: 20 }).subscribe({
      next: (res) => this.movements.set(res.items),
      error: () => {},
    });
  }
}
