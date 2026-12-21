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
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { InventoryApi } from '../../core/services/inventory.api';
import { CatalogDataApi, ProductsApi } from '../../core/services/products.api';
import { ConfigStore } from '../../core/services/config.store';
import { ToastService } from '../../core/services/toast.service';
import { InventoryItemView, MovementView } from '../../core/models/inventory';
import {
  CategoryView,
  ColorView,
  ModelView,
  ProductView,
  SizeSystem,
  SizeView,
} from '../../core/models/catalog';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { StoreDatePipe } from '../../shared/pipes/store-date.pipe';
import { Paginator } from '../../shared/pagination';
import { AuthStore } from '../../core/services/auth.store';
import { prefersReducedMotion, revealPanel } from '../../shared/motion';
import { movementTypeLabel } from '../../shared/labels';
import { ConfirmService } from '../../shared/confirm-dialog';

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
 * quantity, then stock entry / history — happens in one place.
 *
 * The former « Produits » tab is gone; product creation now ships with its
 * first variant and optional initial stock in a single pass.
 */
@Component({
  selector: 'app-inventory-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatSelectModule, MoneyPipe, StoreDatePipe, Paginator],
  host: {
    '(document:click)': 'onDocumentClick()',
    '(document:keydown.escape)': 'closeMore()',
  },
  styles: `
    tbody tr { transition: background 0.15s ease; }
    .group-row { background: var(--color-surface-2); }
    .group-row td { padding-top: 10px; padding-bottom: 10px; }
    .variant-row:hover { background: var(--color-surface-2); }

    /* Keep the table off the card corners — especially the product image,
       the price and the « Ajouter une variante » pill. */
    .catalogue-table-wrap {
      padding-inline: 12px;
    }

    /* The product picture is the fallback; each variant can carry the
       colour-specific photo that customers actually shop by. */
    .variant-thumb {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 1px solid var(--color-hairline);
      border-radius: 10px;
      background: var(--color-surface-2);
      overflow: hidden;
    }
    .variant-thumb img {
      width: 100%;
      height: 100%;
      padding: 2px;
      object-fit: contain;
    }
    .variant-thumb--empty {
      border-style: dashed;
      color: var(--color-ink-tertiary);
      font-size: 11px;
    }
    .variant-thumb--lg {
      width: 56px;
      height: 56px;
    }
    .variant-image-field {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    /* Row actions are icon-first: the label lives in the tooltip, so the
       table stays scannable. .icon-action and .row-actions are the shared
       global vocabulary (same controls as the product sheet). */
    .c-actions { white-space: nowrap; }

    /* ── Stock dialog form ───────────────────────────────────────────── */
    .stock-preview {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 14px;
      border-radius: 10px;
      background: var(--color-surface-2);
      border: 1px solid var(--color-hairline);
    }
    .preview-cell { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
    .preview-cell--after { margin-left: auto; text-align: right; }
    .preview-label { font-size: 11.5px; font-weight: 600; color: var(--color-ink-tertiary); }
    .preview-value {
      font-family: var(--font-display);
      font-size: 24px;
      font-weight: 600;
      line-height: 1.15;
      color: var(--color-ink);
      font-variant-numeric: tabular-nums;
    }
    .preview-cell--after .preview-value { color: var(--color-primary); }
    .preview-arrow { flex: none; color: var(--color-ink-tertiary); }

    /* Quantity stepper — the input is the center of a −/+ control, not a
       field floating alone. */
    .stepper {
      display: inline-flex;
      align-items: center;
      align-self: flex-start;
      border: 1px solid var(--color-hairline-strong);
      border-radius: var(--radius-btn);
      background: var(--color-surface-input);
      overflow: hidden;
    }
    .stepper-btn {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 0;
      background: transparent;
      color: var(--color-ink-muted);
      font-family: var(--font-text);
      font-size: 20px;
      line-height: 1;
      cursor: pointer;
      transition: background-color 0.14s ease-out, color 0.14s ease-out;
    }
    .stepper-btn:hover:not(:disabled) { background: var(--color-surface-2); color: var(--color-ink); }
    .stepper-btn:disabled { opacity: 0.4; cursor: not-allowed; }
    .stepper-input {
      width: 76px;
      height: 44px;
      border: 0;
      border-left: 1px solid var(--color-hairline);
      border-right: 1px solid var(--color-hairline);
      background: transparent;
      color: var(--color-ink);
      text-align: center;
      font-family: var(--font-text);
      font-size: 15px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      -moz-appearance: textfield;
      appearance: textfield;
    }
    .stepper-input::-webkit-outer-spin-button,
    .stepper-input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
    .stepper-input:focus { outline: none; box-shadow: inset 0 0 0 2px var(--color-primary); }

    /* ── History dialog rows ─────────────────────────────────────────── */
    .movement-list { list-style: none; margin: 14px 0 0; padding: 0; display: flex; flex-direction: column; }
    .movement-row { padding: 10px 0; border-bottom: 1px solid var(--color-hairline); }
    .movement-row:last-child { border-bottom: 0; padding-bottom: 2px; }
    .movement-main { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
    .movement-type { font-size: 13px; font-weight: 600; color: var(--color-ink); }
    .movement-qty { font-size: 12.5px; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .movement-qty--in { color: var(--color-success); }
    .movement-qty--out { color: var(--color-danger); }
    .movement-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 2px 10px;
      margin-top: 2px;
      font-size: 11.5px;
      color: var(--color-ink-tertiary);
    }
    .movement-reason { margin: 3px 0 0; font-size: 12px; color: var(--color-ink-subtle); }
    @media (prefers-reduced-motion: reduce) {
      .stepper-btn { transition: none; }
    }

    /* ── Tablets & phones: the table reflows into compact product cards ────
       No horizontal scrolling. The product header keeps a readable framed
       thumbnail (contained, never cropped) and puts its creation action on
       a second line; variant rows show reference + stock/price, then the
       compact action strip. */
    @media (max-width: 1023px) {
      table, tbody { display: block; }
      thead { display: none; }
      tbody tr {
        display: grid;
        align-items: center;
        padding: 9px 0;
      }
      tbody tr > td { display: block; padding: 0; min-width: 0; }

      tbody tr.group-row {
        grid-template-columns: minmax(0, 1fr) auto;
        column-gap: 12px;
        row-gap: 8px;
        padding: 12px 0 10px;
        border-radius: 10px;
      }
      .group-row .c-img { display: none; }
      .group-row .c-name { grid-column: 1; grid-row: 1; }
      .group-row .c-stock { grid-column: 2; grid-row: 1; justify-self: end; }
      .group-row .c-actions { grid-column: 1 / -1; grid-row: 2; justify-self: end; }
      .group-row .c-color, .group-row .c-price { display: none; }
      .group-row .text-action { min-height: 34px; padding: 6px 12px; }

      tbody tr.variant-row {
        grid-template-columns: 42px minmax(0, 1fr) auto auto;
        column-gap: 10px;
        row-gap: 4px;
        padding: 9px 0 7px;
      }
      .variant-row .c-img {
        display: block;
        grid-column: 1;
        grid-row: 1 / span 2;
        align-self: start;
      }
      .variant-row .c-img .variant-thumb {
        width: 42px;
        height: 42px;
      }
      .variant-row .c-color { display: none; }
      .variant-row .c-name { grid-column: 2; grid-row: 1; }
      .variant-row .c-stock { grid-column: 3; grid-row: 1; justify-self: end; }
      .variant-row .c-price { grid-column: 4; grid-row: 1; justify-self: end; }
      .variant-row .c-actions { grid-column: 2 / -1; grid-row: 2; justify-self: end; }

      .row-actions { gap: 4px; }
      .row-actions .icon-action { width: 38px; height: 38px; border-radius: 10px; }
    }

    @media (max-width: 1023px) {
      .catalogue-table-wrap { padding-inline: 12px; }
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

    /* ── Phone sheet for the inline create form ──────────────────────────
       On phones the product creation panel becomes a bottom sheet so it
       never pushes the list away. Action panels use native <dialog>
       (global .action-dialog): centered modal on desktop, bottom sheet
       on phones. */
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
      <div class="sheet-overlay" (click)="onSheetBackdrop($event)">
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
              <div class="flex flex-wrap items-center gap-1">
                <button type="button" class="icon-action icon-action--framed" (click)="createFile.click()"
                        data-tip="Choisir une image" aria-label="Choisir une image">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                       stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect x="3" y="3" width="18" height="18" rx="2" />
                    <circle cx="9" cy="9" r="2" />
                    <path d="m21 15-4.5-4.5L7 21" />
                  </svg>
                </button>
                @if (createImage()) {
                  <button type="button" class="icon-action icon-action--danger" (click)="clearCreateImage()"
                          data-tip="Retirer l’image" aria-label="Retirer l'image">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                         stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M3 6h18" />
                      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                      <path d="M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6" />
                      <path d="M10 11v6M14 11v6" />
                    </svg>
                  </button>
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
          @if (showCreate()) {
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
            Fermer
          } @else {
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            Nouveau produit
          }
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

      <div class="catalogue-table-wrap mt-4">
        <table class="w-full text-sm">
          <thead>
            <tr class="text-left text-[12px] text-ink-tertiary">
              <th class="w-14 py-2 pl-2 pr-3"><span class="sr-only">Photo</span></th>
              <th class="py-2 pr-3">Produit / référence</th>
              <th class="py-2 pr-3">Couleur / taille</th>
              <th class="py-2 pr-3">Stock</th>
              <th class="w-40 py-2 pr-3 text-right">Prix</th>
              <th class="w-[168px] py-2 pl-2 pr-2"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            @for (group of groups(); track group.productId) {
              <!-- Product header — the product name links to its sheet. -->
              <tr class="group-row border-t border-hairline">
                <td class="c-img py-2 pl-2 pr-3"></td>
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
                  @if (group.minPrice === group.maxPrice) {
                    {{ group.minPrice | appMoney }}
                  } @else {
                    {{ group.minPrice | appMoney }} – {{ group.maxPrice | appMoney }}
                  }
                </td>
                <td class="c-actions py-2 pl-2 pr-2 text-right">
                  <div class="row-actions">
                    @if (canWrite()) {
                      <button type="button" class="text-action" (click)="openAdd(group)"
                              aria-haspopup="dialog"
                              [attr.aria-label]="'Ajouter une variante à ' + group.productName">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                             stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M12 5v14M5 12h14" />
                        </svg>
                        Ajouter une variante
                      </button>
                    }
                  </div>
                </td>
              </tr>

              <!-- Variants: the colour-specific picture leads the row; on
                   tablet/phone widths the two low-frequency actions
                   (Historique, Archiver/Restaurer) fold behind a « Plus »
                   menu. -->
              @for (item of group.variants; track item.variantId) {
                <tr class="variant-row border-t border-hairline" [class.opacity-60]="!item.isActive">
                  <td class="c-img py-2 pl-2 pr-3">
                    @if (variantImageSrc(item); as src) {
                      <span class="variant-thumb">
                        <img [src]="src" alt="" />
                      </span>
                    } @else {
                      <span class="variant-thumb variant-thumb--empty" aria-hidden="true">—</span>
                    }
                  </td>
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
                  <td class="c-price whitespace-nowrap py-2 pr-3 text-right text-ink-muted">
                    {{ item.price | appMoney }}
                  </td>
                  <td class="c-actions py-2 pl-2 pr-2 text-right">
                    <div class="row-actions">
                      @if (canWrite()) {
                        <button type="button" class="icon-action" (click)="openStockIn(item)"
                                data-tip="Entrée de stock" aria-haspopup="dialog"
                                [attr.aria-label]="'Entrée de stock pour ' + item.reference">
                          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                               stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M12 5v14M5 12h14" />
                          </svg>
                        </button>
                        <button type="button" class="icon-action" (click)="openEdit(item)"
                                data-tip="Modifier" aria-haspopup="dialog"
                                [attr.aria-label]="'Modifier la variante ' + item.reference">
                          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                               stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M12 20h9" />
                            <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                          </svg>
                        </button>

                        <!-- Desktop: history + archive stay direct. -->
                        <span class="hidden items-center gap-0.5 lg:inline-flex">
                          <button type="button" class="icon-action" (click)="openHistory(item)"
                                  data-tip="Historique" aria-haspopup="dialog"
                                  [attr.aria-label]="'Historique de ' + item.reference">
                            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                 stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                              <path d="M3 3v5h5" />
                              <path d="M12 7v5l3 2" />
                            </svg>
                          </button>
                          <button type="button" class="icon-action" (click)="toggleVariant(item)"
                                  [attr.data-tip]="item.isActive ? 'Archiver' : 'Restaurer'"
                                  [attr.aria-label]="(item.isActive ? 'Archiver la variante ' : 'Restaurer la variante ') + item.reference">
                            @if (item.isActive) {
                              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                   stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <rect x="3" y="4" width="18" height="4" rx="1" />
                                <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8" />
                                <path d="M10 12h4" />
                              </svg>
                            } @else {
                              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                   stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                                <path d="M3 3v5h5" />
                              </svg>
                            }
                          </button>
                        </span>

                        <!-- Phones & tablets: history + archive/restore fold
                             into a 3-dot « Plus » menu so Entrée de stock and
                             Modifier stay one tap away. -->
                        <span class="relative inline-block lg:hidden">
                          <button type="button" class="icon-action more-btn"
                                  (click)="toggleMore(item.variantId, $event)"
                                  data-tip="Plus d'actions" aria-haspopup="menu"
                                  [attr.aria-expanded]="moreFor() === item.variantId"
                                  [attr.aria-label]="'Plus d’actions pour ' + item.reference">
                            <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                              <circle cx="5" cy="12" r="1.8" />
                              <circle cx="12" cy="12" r="1.8" />
                              <circle cx="19" cy="12" r="1.8" />
                            </svg>
                          </button>
                          @if (moreFor() === item.variantId) {
                            <div class="more-menu" role="menu"
                                 [attr.aria-label]="'Actions pour ' + item.reference"
                                 (click)="$event.stopPropagation()">
                              <button type="button" role="menuitem" class="more-item"
                                      (click)="openHistory(item)">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                     stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                                  <path d="M3 3v5h5" />
                                  <path d="M12 7v5l3 2" />
                                </svg>
                                <span>Historique</span>
                              </button>
                              <button type="button" role="menuitem" class="more-item"
                                      (click)="toggleVariant(item)">
                                @if (item.isActive) {
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                       stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                    <rect x="3" y="4" width="18" height="4" rx="1" />
                                    <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8" />
                                    <path d="M10 12h4" />
                                  </svg>
                                } @else {
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                       stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                                    <path d="M3 3v5h5" />
                                  </svg>
                                }
                                <span>{{ item.isActive ? 'Archiver' : 'Restaurer' }}</span>
                              </button>
                            </div>
                          }
                        </span>
                      } @else {
                        <button type="button" class="icon-action" (click)="openHistory(item)"
                                data-tip="Historique" aria-haspopup="dialog"
                                [attr.aria-label]="'Historique de ' + item.reference">
                          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                               stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                            <path d="M3 3v5h5" />
                            <path d="M12 7v5l3 2" />
                          </svg>
                        </button>
                      }
                    </div>
                  </td>
                </tr>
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

    <!-- ── Add variant dialog ──────────────────────────────────────────── -->
    @if (addTarget(); as group) {
      <dialog class="action-dialog" data-add-variant aria-label="Nouvelle variante" (close)="closeAdd()" (click)="onDialogBackdrop($event)">
        <div class="dialog-card">
          <div class="dialog-head">
            <div>
              <h2 class="dialog-title">Nouvelle variante</h2>
              <p class="dialog-sub">{{ group.productName }} · {{ group.categoryName }} / {{ group.modelName }}</p>
            </div>
            <button type="button" class="icon-action dialog-close" (click)="closeAdd()"
                    aria-label="Fermer" data-tip="Fermer">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          <form [formGroup]="addForm" (ngSubmit)="submitAdd(group)" class="dialog-body">
            <div class="field-row">
              <label class="field">
                <span class="field-label">Couleur</span>
                <select formControlName="colorId" class="login-input">
                  <option value="">—</option>
                  @for (c of colors(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
                </select>
              </label>
              <label class="field">
                <span class="field-label">Taille {{ addSizeHint() }}</span>
                <select formControlName="sizeId" class="login-input">
                  <option value="">—</option>
                  @for (s of addSizes(); track s.id) { <option [value]="s.id">{{ s.label }}</option> }
                </select>
              </label>
            </div>
            <label class="field">
              <span class="field-label">Référence <span class="field-opt">(unique)</span></span>
              <input formControlName="reference" class="login-input" autofocus />
            </label>
            <div class="field">
              <span class="field-label">Photo de la variante <span class="field-opt">(optionnel)</span></span>
              <div class="variant-image-field">
                @if (addPreview(); as preview) {
                  <span class="variant-thumb variant-thumb--lg"><img [src]="preview" alt="" /></span>
                } @else {
                  <span class="variant-thumb variant-thumb--lg variant-thumb--empty" aria-hidden="true">—</span>
                }
                <div class="flex flex-wrap items-center gap-1">
                  <button type="button" class="icon-action icon-action--framed" (click)="addImageFile.click()"
                          data-tip="Choisir une photo" aria-label="Choisir une photo pour la variante">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                         stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <rect x="3" y="3" width="18" height="18" rx="2" />
                      <circle cx="9" cy="9" r="2" />
                      <path d="m21 15-4.5-4.5L7 21" />
                    </svg>
                  </button>
                  @if (addPreview()) {
                    <button type="button" class="icon-action icon-action--danger" (click)="clearAddImage()"
                            data-tip="Retirer la photo" aria-label="Retirer la photo de la variante">
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                           stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M3 6h18" />
                        <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                        <path d="M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6" />
                        <path d="M10 11v6M14 11v6" />
                      </svg>
                    </button>
                  }
                </div>
              </div>
              <p class="field-hint">La photo de la couleur ; la photo produit sert de secours.</p>
              <input #addImageFile type="file" class="hidden" accept="image/jpeg,image/png,image/webp"
                     (change)="onAddImage($event)" />
            </div>
            <div class="field-row">
              <label class="field">
                <span class="field-label">Prix</span>
                <input formControlName="price" type="number" min="0" step="0.01" class="login-input" />
              </label>
              <label class="field">
                <span class="field-label">Stock initial <span class="field-opt">(optionnel)</span></span>
                <input formControlName="quantity" type="number" min="0" step="1" class="login-input" placeholder="0" />
              </label>
            </div>
            <div class="dialog-actions">
              <button type="button" class="btn-quiet" (click)="closeAdd()">Annuler</button>
              <button type="submit" class="btn-primary" [disabled]="savingVariant()">
                {{ savingVariant() ? 'Création…' : 'Ajouter la variante' }}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    }

    <!-- ── Edit variant dialog ─────────────────────────────────────────── -->
    @if (editTarget(); as target) {
      <dialog class="action-dialog" data-edit-variant aria-label="Modifier la variante" (close)="closeEdit()" (click)="onDialogBackdrop($event)">
        <div class="dialog-card">
          <div class="dialog-head">
            <div>
              <h2 class="dialog-title">Modifier la variante</h2>
              <p class="dialog-sub">{{ editProduct()?.name || target.productName }} · <span class="font-mono-refs">{{ target.reference }}</span></p>
            </div>
            <button type="button" class="icon-action dialog-close" (click)="closeEdit()"
                    aria-label="Fermer" data-tip="Fermer">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          <form [formGroup]="editForm" (ngSubmit)="saveEdit()" class="dialog-body">
            <div class="field-row">
              <label class="field">
                <span class="field-label">Couleur</span>
                <select formControlName="colorId" class="login-input">
                  <option value="">—</option>
                  @for (c of colors(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
                </select>
              </label>
              <label class="field">
                <span class="field-label">Taille {{ editSizeHint() }}</span>
                <select formControlName="sizeId" class="login-input">
                  <option value="">—</option>
                  @for (s of editSizes(); track s.id) { <option [value]="s.id">{{ s.label }}</option> }
                </select>
              </label>
            </div>
            <label class="field">
              <span class="field-label">Référence <span class="field-opt">(unique)</span></span>
              <input formControlName="reference" class="login-input" autofocus />
            </label>
            <div class="field">
              <span class="field-label">Photo de la variante <span class="field-opt">(optionnel)</span></span>
              <div class="variant-image-field">
                @if (editImageSrc(); as src) {
                  <span class="variant-thumb variant-thumb--lg"><img [src]="src" alt="" /></span>
                } @else {
                  <span class="variant-thumb variant-thumb--lg variant-thumb--empty" aria-hidden="true">—</span>
                }
                <div class="flex flex-wrap items-center gap-1">
                  <button type="button" class="icon-action icon-action--framed" (click)="editImageFile.click()"
                          data-tip="Choisir une photo" aria-label="Choisir une photo pour la variante">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                         stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <rect x="3" y="3" width="18" height="18" rx="2" />
                      <circle cx="9" cy="9" r="2" />
                      <path d="m21 15-4.5-4.5L7 21" />
                    </svg>
                  </button>
                  @if (editPreview() || (target.variantImagePath && !editRemoveImage())) {
                    <button type="button" class="icon-action icon-action--danger" (click)="clearEditImage()"
                            data-tip="Retirer la photo" aria-label="Retirer la photo de la variante">
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                           stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M3 6h18" />
                        <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                        <path d="M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6" />
                        <path d="M10 11v6M14 11v6" />
                      </svg>
                    </button>
                  }
                </div>
              </div>
              <p class="field-hint">
                @if (target.variantImagePath && !editRemoveImage()) {
                  Photo propre à cette variante.
                } @else {
                  Photo produit utilisée par défaut.
                }
              </p>
              <input #editImageFile type="file" class="hidden" accept="image/jpeg,image/png,image/webp"
                     (change)="onEditImage($event)" />
            </div>
            <label class="field">
              <span class="field-label">Prix</span>
              <input formControlName="price" type="number" min="0" step="0.01" class="login-input" />
            </label>
            <div class="dialog-actions">
              <button type="button" class="btn-quiet" (click)="closeEdit()">Annuler</button>
              <button type="submit" class="btn-primary" [disabled]="savingVariant()">
                {{ savingVariant() ? 'Enregistrement…' : 'Enregistrer' }}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    }

    <!-- ── Stock entry dialog ──────────────────────────────────────────── -->
    @if (stockInTarget(); as target) {
      <dialog class="action-dialog" data-stockin aria-label="Entrée de stock" (close)="stockInTarget.set(null)" (click)="onDialogBackdrop($event)">
        <div class="dialog-card">
          <div class="dialog-head">
            <div>
              <h2 class="dialog-title">Entrée de stock</h2>
              <p class="dialog-sub">
                {{ target.productName }} · <span class="font-mono-refs">{{ target.reference }}</span> ·
                {{ target.colorName || '—' }} / {{ target.sizeLabel || '—' }}
              </p>
            </div>
            <button type="button" class="icon-action dialog-close" (click)="stockInTarget.set(null)"
                    aria-label="Fermer" data-tip="Fermer">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          <form [formGroup]="stockInForm" (ngSubmit)="submitStockIn()" class="dialog-body">
            <div class="stock-preview">
              <div class="preview-cell">
                <span class="preview-label">Stock actuel</span>
                <span class="preview-value">{{ target.stockQuantity }}</span>
              </div>
              <span class="preview-arrow" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </span>
              <div class="preview-cell preview-cell--after">
                <span class="preview-label">Après entrée</span>
                <span class="preview-value">{{ stockInPreview()?.to }}</span>
              </div>
            </div>

            <div class="field">
              <span class="field-label">Type d'entrée</span>
              <div class="seg" role="group" aria-label="Type d'entrée">
                <button type="button" class="seg-btn"
                        [class.seg-btn--active]="stockInForm.controls.movementType.value === 'PURCHASE_ENTRY'"
                        [attr.aria-pressed]="stockInForm.controls.movementType.value === 'PURCHASE_ENTRY'"
                        (click)="setStockInType('PURCHASE_ENTRY')">Achat fournisseur</button>
                <button type="button" class="seg-btn"
                        [class.seg-btn--active]="stockInForm.controls.movementType.value === 'INITIAL_ENTRY'"
                        [attr.aria-pressed]="stockInForm.controls.movementType.value === 'INITIAL_ENTRY'"
                        (click)="setStockInType('INITIAL_ENTRY')">Entrée initiale</button>
              </div>
            </div>

            <div class="field-row">
              <div class="field">
                <span class="field-label">Quantité</span>
                <div class="stepper">
                  <button type="button" class="stepper-btn" (click)="stepQuantity(-1)"
                          [disabled]="stockInForm.controls.quantity.value <= 1"
                          aria-label="Diminuer la quantité">−</button>
                  <input formControlName="quantity" type="number" min="1" max="100000" step="1"
                         inputmode="numeric" class="stepper-input" autofocus
                         aria-label="Quantité reçue" />
                  <button type="button" class="stepper-btn" (click)="stepQuantity(1)"
                          [disabled]="stockInForm.controls.quantity.value >= 100000"
                          aria-label="Augmenter la quantité">+</button>
                </div>
              </div>
              <label class="field">
                <span class="field-label">Source <span class="field-opt">(optionnel)</span></span>
                <input formControlName="source" class="login-input" placeholder="Fournisseur…" />
              </label>
            </div>

            <label class="field">
              <span class="field-label">Note <span class="field-opt">(optionnel)</span></span>
              <input formControlName="note" class="login-input" placeholder="Ex. bon de livraison n° …" />
            </label>

            <div class="dialog-actions">
              <button type="button" class="btn-quiet" (click)="stockInTarget.set(null)">Annuler</button>
              <button type="submit" class="btn-primary" [disabled]="stockInForm.invalid">Confirmer l'entrée</button>
            </div>
          </form>
        </div>
      </dialog>
    }

    <!-- ── Stock history dialog ────────────────────────────────────────── -->
    @if (historyTarget(); as target) {
      <dialog class="action-dialog" data-history aria-label="Historique du stock" (close)="historyTarget.set(null)" (click)="onDialogBackdrop($event)">
        <div class="dialog-card">
          <div class="dialog-head">
            <div>
              <h2 class="dialog-title">Historique du stock</h2>
              <p class="dialog-sub">
                {{ target.productName }} · <span class="font-mono-refs">{{ target.reference }}</span>
              </p>
            </div>
            <button type="button" class="icon-action dialog-close" (click)="historyTarget.set(null)"
                    aria-label="Fermer" data-tip="Fermer">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          @if (historyLoading()) {
            <p class="dialog-empty">Chargement…</p>
          } @else {
            <ul class="movement-list">
              @for (m of movements(); track m.id) {
                <li class="movement-row">
                  <div class="movement-main">
                    <span class="movement-type">{{ typeLabel(m.movementType) }}</span>
                    <span class="movement-qty"
                          [class.movement-qty--in]="m.direction === 'IN'"
                          [class.movement-qty--out]="m.direction === 'OUT'">
                      {{ m.direction === 'IN' ? '+' : '−' }}{{ m.quantity }}
                    </span>
                  </div>
                  <div class="movement-meta">
                    <span>Stock après : <strong class="text-ink">{{ m.resultingQuantity }}</strong></span>
                    <span>{{ m.createdAt | appDate }}</span>
                    @if (m.createdBy) { <span>{{ m.createdBy }}</span> }
                  </div>
                  @if (m.reason) { <p class="movement-reason">{{ m.reason }}</p> }
                </li>
              } @empty {
                <li class="dialog-empty">Aucun mouvement.</li>
              }
            </ul>
          }
        </div>
      </dialog>
    }
  `,
})
export class InventoryTable {
  private readonly api = inject(InventoryApi);
  readonly productsApi = inject(ProductsApi);
  private readonly catalogApi = inject(CatalogDataApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthStore);
  private readonly config = inject(ConfigStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly route = inject(ActivatedRoute);

  readonly items = signal<InventoryItemView[]>([]);
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly categories = signal<CategoryView[]>([]);
  readonly colors = signal<ColorView[]>([]);
  readonly allSizes = signal<SizeView[]>([]);
  readonly stockInTarget = signal<InventoryItemView | null>(null);
  readonly historyTarget = signal<InventoryItemView | null>(null);
  readonly movements = signal<MovementView[]>([]);
  readonly historyLoading = signal(false);
  /** Variant whose « Plus » overflow menu is open (phones & tablets). */
  readonly moreFor = signal<string | null>(null);

  /* ── Creation (product + first variant + initial stock) ─────────────── */
  readonly showCreate = signal(false);
  readonly creating = signal(false);
  readonly createModels = signal<ModelView[]>([]);
  readonly createImage = signal<File | null>(null);
  readonly createPreview = signal<string | null>(null);

  /* ── Add / edit variant ─────────────────────────────────────────────── */
  readonly addTarget = signal<ProductGroup | null>(null);
  readonly addProduct = signal<ProductView | null>(null);
  readonly addImage = signal<File | null>(null);
  readonly addPreview = signal<string | null>(null);
  readonly editTarget = signal<InventoryItemView | null>(null);
  readonly editProduct = signal<ProductView | null>(null);
  readonly editImage = signal<File | null>(null);
  readonly editPreview = signal<string | null>(null);
  readonly editRemoveImage = signal(false);
  readonly savingVariant = signal(false);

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
    quantity: [1, [Validators.required, Validators.min(1), Validators.max(100000)]],
    movementType: ['PURCHASE_ENTRY' as 'PURCHASE_ENTRY' | 'INITIAL_ENTRY'],
    source: [''],
    note: [''],
  });

  /** Live form values as signals → drives the resulting-stock preview. */
  private readonly stockInValue = toSignal(this.stockInForm.valueChanges, { initialValue: this.stockInForm.getRawValue() });

  readonly stockInPreview = computed(() => {
    const t = this.stockInTarget();
    if (!t) return null;
    const q = Math.min(100000, Math.max(0, Math.floor(Number(this.stockInValue().quantity) || 0)));
    return { from: t.stockQuantity, to: t.stockQuantity + q };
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

  /** Preview wins, then the variant's own photo, then the product fallback. */
  readonly editImageSrc = computed(() => {
    const preview = this.editPreview();
    if (preview) return preview;
    if (this.editRemoveImage()) return null;
    const target = this.editTarget();
    return target ? this.variantImageSrc(target) : null;
  });

  /** Colour-specific variant photo, falling back to the product picture. */
  variantImageSrc(item: InventoryItemView): string | null {
    if (item.variantImagePath) {
      return this.productsApi.variantImageUrl(item.variantId, item.variantImagePath);
    }
    return item.imagePath
      ? this.productsApi.imageUrl(item.productId, item.imagePath)
      : null;
  }

  /** Wire enums → French labels (display only). */
  typeLabel(type: string): string {
    return movementTypeLabel(type);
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
    // Deep link from the dashboard low-stock panel: preselect the filter
    // before the first load so the list is already narrowed on arrival.
    if (this.route.snapshot.queryParamMap.get('lowStock') === 'true') {
      this.filterForm.controls.lowOnly.setValue(true);
    }
    this.reload();

    const isPhone = () => window.matchMedia('(max-width: 767px)').matches;

    // Action panels are native <dialog> elements: open them modally as soon
    // as the template renders (showModal gives focus trap, Esc and inert page).
    afterRenderEffect(() => {
      this.addTarget();
      this.editTarget();
      this.stockInTarget();
      this.historyTarget();
      const root = this.host.nativeElement;
      for (const sel of ['dialog[data-add-variant]', 'dialog[data-edit-variant]', 'dialog[data-stockin]', 'dialog[data-history]']) {
        const dialog = root.querySelector<HTMLDialogElement>(sel);
        if (dialog && !dialog.open) dialog.showModal();
      }
    });

    // The inline create panel still reveals and scrolls into view on desktop.
    afterRenderEffect((onCleanup) => {
      if (!this.showCreate()) return;
      onCleanup(() => {});
      const el = this.host.nativeElement.querySelector<HTMLElement>('[data-create]');
      if (isPhone()) return;
      revealPanel(el);
      el?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    });

    // Freeze the page behind any dialog, and behind the phone create sheet.
    effect((onCleanup) => {
      const dialogOpen =
        this.addTarget() !== null ||
        this.editTarget() !== null ||
        this.stockInTarget() !== null ||
        this.historyTarget() !== null;
      const sheetOpen = this.showCreate() && isPhone();
      if (typeof document === 'undefined') return;
      document.body.classList.toggle('no-scroll', dialogOpen || sheetOpen);
      onCleanup(() => document.body.classList.remove('no-scroll'));
    });
  }

  /** Tap on the dimmed area closes the phone sheet. */
  onSheetBackdrop(event: MouseEvent): void {
    if (event.target !== event.currentTarget) return;
    this.cancelCreate();
  }

  /** Toggle the « Plus » overflow menu of one variant row. */
  toggleMore(variantId: string, event: Event): void {
    event.stopPropagation();
    this.moreFor.update((current) => (current === variantId ? null : variantId));
  }

  onDocumentClick(): void {
    if (this.moreFor() !== null) this.moreFor.set(null);
  }

  closeMore(): void {
    if (this.moreFor() !== null) this.moreFor.set(null);
  }

  /** A click on the dialog backdrop (outside the card) closes the dialog. */
  onDialogBackdrop(event: MouseEvent): void {
    const dialog = event.currentTarget as HTMLDialogElement | null;
    if (dialog && event.target === dialog) dialog.close();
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

  closeAdd(): void {
    this.addTarget.set(null);
    this.clearAddImage();
  }

  closeEdit(): void {
    this.editTarget.set(null);
    this.clearEditImage();
  }

  onAddImage(event: Event): void {
    const file = this.pickImage(event);
    if (!file) return;
    this.revokeAddPreview();
    this.addImage.set(file);
    this.addPreview.set(URL.createObjectURL(file));
  }

  clearAddImage(): void {
    this.revokeAddPreview();
    this.addImage.set(null);
    this.addPreview.set(null);
  }

  onEditImage(event: Event): void {
    const file = this.pickImage(event);
    if (!file) return;
    this.revokeEditPreview();
    this.editImage.set(file);
    this.editPreview.set(URL.createObjectURL(file));
    this.editRemoveImage.set(false);
  }

  clearEditImage(): void {
    this.revokeEditPreview();
    this.editImage.set(null);
    this.editPreview.set(null);
    this.editRemoveImage.set(this.editTarget()?.variantImagePath != null);
  }

  private pickImage(event: Event): File | null {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file || !this.validateImage(file)) return null;
    return file;
  }

  private revokeAddPreview(): void {
    const url = this.addPreview();
    if (url) URL.revokeObjectURL(url);
  }

  private revokeEditPreview(): void {
    const url = this.editPreview();
    if (url) URL.revokeObjectURL(url);
  }

  async openAdd(group: ProductGroup): Promise<void> {
    this.moreFor.set(null);
    this.closeEdit();
    this.clearAddImage();
    this.addTarget.set(group);
    this.addProduct.set(null);
    this.addForm.reset({ colorId: '', sizeId: '', reference: '', price: 0, quantity: 0 });
    const product = await this.loadProduct(group.productId);
    if (this.addTarget()?.productId === group.productId) this.addProduct.set(product);
  }

  async submitAdd(group: ProductGroup): Promise<void> {
    const v = this.addForm.getRawValue();
    if (!v.reference.trim() || !(Number(v.price) >= 0)) {
      this.toast.info('Référence et prix sont requis.');
      return;
    }
    const image = this.addImage();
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
      let imageSent = true;
      if (image) {
        try {
          await firstValueFrom(this.productsApi.uploadVariantImage(variant.id, image));
        } catch {
          imageSent = false;
        }
      }
      this.toast.success(imageSent ? 'Variante ajoutée' : 'Variante ajoutée — photo non envoyée');
      this.closeAdd();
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
    this.moreFor.set(null);
    this.closeAdd();
    this.revokeEditPreview();
    this.editImage.set(null);
    this.editPreview.set(null);
    this.editRemoveImage.set(false);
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
    const image = this.editImage();
    const removeImage = this.editRemoveImage();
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
      let imageSaved = true;
      if (image) {
        try {
          await firstValueFrom(this.productsApi.uploadVariantImage(target.variantId, image));
        } catch {
          imageSaved = false;
        }
      } else if (removeImage) {
        try {
          await firstValueFrom(this.productsApi.deleteVariantImage(target.variantId));
        } catch {
          imageSaved = false;
        }
      }
      this.toast.success(imageSaved ? 'Variante modifiée' : 'Variante modifiée — photo non mise à jour');
      this.closeEdit();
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

  async toggleVariant(item: InventoryItemView): Promise<void> {
    this.moreFor.set(null);
    const archiving = item.isActive;
    const ok = await this.confirm.open({
      title: archiving
        ? `Archiver la variante ${item.reference} ?`
        : `Restaurer la variante ${item.reference} ?`,
      message: archiving
        ? "Elle ne sera plus disponible à la vente ni dans le catalogue actif. Son stock et son historique sont conservés."
        : 'Elle redeviendra disponible à la vente et dans le catalogue actif.',
      note: archiving ? 'Vous pourrez la restaurer à tout moment.' : undefined,
      confirmLabel: archiving ? 'Archiver' : 'Restaurer',
      danger: archiving,
    });
    if (!ok) return;
    this.productsApi.updateVariant(item.variantId, { isActive: !item.isActive }).subscribe({
      next: () => {
        this.toast.success(item.isActive ? 'Variante archivée' : 'Variante restaurée');
        this.editTarget.set(null);
        this.reload();
      },
      error: () => {},
    });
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
    this.moreFor.set(null);
    this.stockInTarget.set(item);
    this.stockInForm.reset({ quantity: 1, movementType: 'PURCHASE_ENTRY', source: '', note: '' });
  }

  setStockInType(type: 'PURCHASE_ENTRY' | 'INITIAL_ENTRY'): void {
    this.stockInForm.controls.movementType.setValue(type);
  }

  /** Stepper buttons nudge the quantity inside the API bounds (1–100000). */
  stepQuantity(delta: number): void {
    const ctrl = this.stockInForm.controls.quantity;
    const next = Math.min(100000, Math.max(1, Math.floor(Number(ctrl.value) || 0) + delta));
    ctrl.setValue(next);
    ctrl.markAsDirty();
  }

  submitStockIn(): void {
    const target = this.stockInTarget();
    if (!target || this.stockInForm.invalid) return;
    const v = this.stockInForm.getRawValue();
    this.api.stockIn({
      variantId: target.variantId,
      movementType: v.movementType,
      quantity: Number(v.quantity),
      source: v.source.trim() || null,
      note: v.note.trim() || null,
    }).subscribe({
      next: () => {
        this.toast.success('Entrée de stock enregistrée');
        this.stockInTarget.set(null);
        this.reload();
      },
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }

  openHistory(item: InventoryItemView): void {
    this.moreFor.set(null);
    this.historyTarget.set(item);
    this.movements.set([]);
    this.historyLoading.set(true);
    this.api.movementsForVariant(item.variantId, { page: 0, size: 20 }).subscribe({
      next: (res) => {
        this.movements.set(res.items);
        this.historyLoading.set(false);
      },
      error: () => this.historyLoading.set(false),
    });
  }
}
