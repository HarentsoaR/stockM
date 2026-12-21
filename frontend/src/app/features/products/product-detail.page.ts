import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ProductsApi, CatalogDataApi } from '../../core/services/products.api';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmService } from '../../shared/confirm-dialog';
import { ProductView, VariantView, ColorView, SizeView } from '../../core/models/catalog';
import { MoneyPipe } from '../../shared/pipes/money.pipe';

@Component({
  selector: 'app-product-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, MoneyPipe],
  styles: `
    .variant-row { transition: background-color 0.15s ease; }
    .variant-row:hover { background: var(--color-surface-2); }

    .variant-thumb {
      display: grid;
      place-items: center;
      width: 56px;
      height: 56px;
      flex: none;
      border: 1px solid var(--color-hairline);
      border-radius: 10px;
      background: var(--color-surface-2);
      overflow: hidden;
    }
    .variant-thumb img { width: 100%; height: 100%; padding: 2px; object-fit: contain; }
    .variant-thumb--empty {
      border-style: dashed;
      color: var(--color-ink-tertiary);
      font-size: 12px;
    }
    .variant-image-field { display: flex; align-items: center; gap: 10px; }

    /* Phones: each variant becomes a compact card (reference + status, then
       color/size/price/stock, then the icon actions) — no sideways scroll. */
    @media (max-width: 639px) {
      table, tbody { display: block; }
      thead { display: none; }
      .variant-row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 4px 8px;
        align-items: start;
        padding: 10px 0;
      }
      .variant-row > td { display: block; padding: 0; }
      .variant-row .c-ref { grid-column: 1; grid-row: 1; }
      .variant-row .c-status { grid-column: 2; grid-row: 1; justify-self: end; padding-top: 2px; }
      .variant-row .c-color,
      .variant-row .c-size,
      .variant-row .c-price,
      .variant-row .c-stock { display: none; }
      .variant-row .c-actions { grid-column: 1 / -1; grid-row: 2; justify-self: end; }
      .row-actions .icon-action { width: 38px; height: 38px; border-radius: 10px; }
      .empty-row { display: block; }
    }
    @media (prefers-reduced-motion: reduce) {
      .variant-row { transition: none; }
    }
  `,
  template: `
    @if (product(); as p) {
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="min-w-0">
          <a routerLink="/products" class="text-sm text-ink-subtle no-underline hover:text-ink">← Catalogue</a>
          <h1 class="type-display mt-2 mb-0 text-[28px] text-ink">{{ p.name }}</h1>
          <p class="mt-1 mb-0 text-sm text-ink-subtle">{{ p.categoryName }} / {{ p.modelName }}</p>
          @if (p.description) {
            <p class="mt-2 mb-0 text-sm text-ink-muted">{{ p.description }}</p>
          }
        </div>
        <div class="flex shrink-0 items-start gap-3">
          @if (p.imagePath) {
            <img [src]="api.imageUrl(p.id, p.imagePath)" class="h-28 w-28 rounded-lg border border-hairline object-cover" alt="" />
          }
          <button
            type="button"
            class="icon-action"
            (click)="toggleProduct(p)"
            [attr.data-tip]="p.isActive ? 'Archiver le produit' : 'Restaurer le produit'"
            [attr.aria-label]="p.isActive ? 'Archiver le produit' : 'Restaurer le produit'">
            @if (p.isActive) {
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3" y="4" width="18" height="4" rx="1" />
                <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8" />
                <path d="M10 12h4" />
              </svg>
            } @else {
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            }
          </button>
        </div>
      </div>

      <section class="card mt-4 p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="m-0 text-base text-ink">Image</h2>
          <p class="m-0 text-[13px] text-ink-tertiary">JPG, PNG ou WebP — 5 Mo max</p>
        </div>

        <div class="mt-3 flex flex-wrap items-center gap-4">
          @if (previewUrl(); as preview) {
            <img [src]="preview" class="h-24 w-24 rounded-lg border border-hairline object-cover" alt="Aperçu" />
          } @else if (p.imagePath) {
            <img [src]="api.imageUrl(p.id, p.imagePath)" class="h-24 w-24 rounded-lg border border-hairline object-cover" alt="" />
          } @else {
            <div class="grid h-24 w-24 place-items-center rounded-lg border border-dashed border-hairline-strong text-[12px] text-ink-tertiary">
              Aucune
            </div>
          }

          <div class="flex min-w-0 flex-col gap-2">
            <p class="m-0 text-sm text-ink-muted">Choisissez un fichier ou prenez une photo depuis le téléphone.</p>
            @if (pendingFile(); as file) {
              <p class="m-0 text-[13px] text-ink-tertiary">{{ file.name }} · {{ formatSize(file.size) }}</p>
            }
            <div class="flex flex-wrap items-center gap-1">
              <button
                type="button"
                class="icon-action"
                [disabled]="uploading()"
                (click)="fileInput.click()"
                data-tip="Choisir une image"
                aria-label="Choisir une image">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <circle cx="9" cy="9" r="2" />
                  <path d="m21 15-4.5-4.5L7 21" />
                </svg>
              </button>
              <button
                type="button"
                class="icon-action"
                [disabled]="uploading()"
                (click)="cameraInput.click()"
                data-tip="Prendre une photo"
                aria-label="Prendre une photo">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z" />
                  <circle cx="12" cy="13" r="3.5" />
                </svg>
              </button>
              @if (pendingFile()) {
                <button
                  type="button"
                  class="icon-action icon-action--primary"
                  [disabled]="uploading()"
                  (click)="upload()"
                  [attr.data-tip]="uploading() ? 'Envoi…' : 'Envoyer l’image'"
                  aria-label="Envoyer l'image">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                       stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M12 19V5" />
                    <path d="m5 12 7-7 7 7" />
                  </svg>
                </button>
                <button
                  type="button"
                  class="icon-action"
                  [disabled]="uploading()"
                  (click)="cancelSelection()"
                  data-tip="Annuler"
                  aria-label="Annuler la sélection">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                       stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              } @else if (p.imagePath) {
                <button
                  type="button"
                  class="icon-action icon-action--danger"
                  (click)="removeImage()"
                  data-tip="Retirer l’image"
                  aria-label="Retirer l'image">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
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
        </div>

        <input #fileInput type="file" class="hidden" accept="image/jpeg,image/png,image/webp" (change)="onFile($event)" />
        <input #cameraInput type="file" class="hidden" accept="image/*" capture="environment" (change)="onFile($event)" />
      </section>

      <section class="card mt-4 p-4">
        <div class="flex items-center justify-between gap-3">
          <h2 class="m-0 text-base text-ink">Variantes ({{ p.variants.length }})</h2>
          <button type="button" class="text-action" (click)="toggleCreate()" aria-haspopup="dialog">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            Nouvelle variante
          </button>
        </div>

        <div class="mt-3 overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="text-left text-[12px] text-ink-tertiary">
                <th class="py-2 pr-3">Référence</th><th class="py-2 pr-3">Couleur</th><th class="py-2 pr-3">Taille</th>
                <th class="py-2 pr-3">Prix</th><th class="py-2 pr-3">Stock</th><th class="py-2 pr-3">Statut</th>
                <th class="w-32 py-2 pr-1 text-right"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              @for (v of p.variants; track v.id) {
                <tr class="variant-row border-t border-hairline" [class.opacity-60]="!v.isActive">
                  <td class="c-ref py-2 pr-3">
                    <span class="font-mono-refs text-ink">{{ v.reference }}</span>
                    <div class="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[12px] text-ink-tertiary sm:hidden">
                      <span>{{ v.color || '—' }} / {{ v.size || '—' }}</span>
                      <span>{{ v.price | appMoney }}</span>
                      <span>Stock {{ v.stockQuantity }}</span>
                    </div>
                  </td>
                  <td class="c-color py-2 pr-3">{{ v.color || '—' }}</td>
                  <td class="c-size py-2 pr-3">{{ v.size || '—' }}</td>
                  <td class="c-price py-2 pr-3">{{ v.price | appMoney }}</td>
                  <td class="c-stock py-2 pr-3">{{ v.stockQuantity }}</td>
                  <td class="c-status py-2 pr-3"><span class="status-badge">{{ v.isActive ? 'Actif' : 'Archivé' }}</span></td>
                  <td class="c-actions py-2 pr-1 text-right">
                    <div class="row-actions">
                      <button
                        type="button"
                        class="icon-action"
                        (click)="openEdit(v)"
                        aria-haspopup="dialog"
                        data-tip="Modifier"
                        [attr.aria-label]="'Modifier la variante ' + v.reference">
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                             stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M12 20h9" />
                          <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        class="icon-action"
                        (click)="toggleVariant(v)"
                        [attr.data-tip]="v.isActive ? 'Archiver' : 'Restaurer'"
                        [attr.aria-label]="(v.isActive ? 'Archiver la variante ' : 'Restaurer la variante ') + v.reference">
                        @if (v.isActive) {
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
                      <button
                        type="button"
                        class="icon-action icon-action--danger"
                        (click)="removeVariant(v)"
                        data-tip="Supprimer"
                        [attr.aria-label]="'Supprimer la variante ' + v.reference">
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                             stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M3 6h18" />
                          <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                          <path d="M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6" />
                          <path d="M10 11v6M14 11v6" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr class="empty-row"><td colspan="7" class="py-6 text-center text-ink-tertiary">Aucune variante.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <!-- ── New variant dialog ────────────────────────────────────────── -->
      @if (showVariant()) {
        <dialog class="action-dialog" data-variant-create aria-label="Nouvelle variante" (close)="closeCreate()" (click)="onDialogBackdrop($event)">
          <div class="dialog-card">
            <div class="dialog-head">
              <div>
                <h2 class="dialog-title">Nouvelle variante</h2>
                <p class="dialog-sub">{{ p.name }} · {{ p.categoryName }} / {{ p.modelName }}</p>
              </div>
              <button type="button" class="icon-action dialog-close" (click)="closeCreate()"
                      aria-label="Fermer" data-tip="Fermer">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form [formGroup]="variantForm" (ngSubmit)="createVariant()" class="dialog-body">
              <div class="field-row">
                <label class="field">
                  <span class="field-label">Couleur</span>
                  <select formControlName="colorId" class="login-input">
                    <option value="">—</option>
                    @for (c of colors(); track c.id) {
                      <option [value]="c.id">{{ c.name }}</option>
                    }
                  </select>
                </label>
                <label class="field">
                  <span class="field-label">Taille {{ p.sizeSystem === 'NONE' ? '(aucune)' : '' }}</span>
                  <select formControlName="sizeId" class="login-input">
                    <option value="">—</option>
                    @for (s of sizes(); track s.id) {
                      <option [value]="s.id">{{ s.label }}</option>
                    }
                  </select>
                </label>
              </div>
              <label class="field">
                <span class="field-label">Référence <span class="field-opt">(unique)</span></span>
                <input formControlName="reference" class="login-input" autofocus />
              </label>
              <label class="field">
                <span class="field-label">Prix</span>
                <input formControlName="price" type="number" min="0" step="0.01" class="login-input" />
              </label>
              <div class="field">
                <span class="field-label">Photo de la variante <span class="field-opt">(optionnel)</span></span>
                <div class="variant-image-field">
                  @if (variantPreview(); as preview) {
                    <span class="variant-thumb"><img [src]="preview" alt="" /></span>
                  } @else if (p.imagePath) {
                    <span class="variant-thumb"><img [src]="api.imageUrl(p.id, p.imagePath)" alt="" /></span>
                  } @else {
                    <span class="variant-thumb variant-thumb--empty" aria-hidden="true">—</span>
                  }
                  <div class="flex flex-wrap items-center gap-1">
                    <button type="button" class="icon-action icon-action--framed" [disabled]="saving()"
                            (click)="variantCreateFile.click()"
                            data-tip="Choisir une photo" aria-label="Choisir une photo pour la variante">
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                           stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <rect x="3" y="3" width="18" height="18" rx="2" />
                        <circle cx="9" cy="9" r="2" />
                        <path d="m21 15-4.5-4.5L7 21" />
                      </svg>
                    </button>
                    @if (variantPreview()) {
                      <button type="button" class="icon-action icon-action--danger" [disabled]="saving()"
                              (click)="clearVariantImage()"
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
                <input #variantCreateFile type="file" class="hidden" accept="image/jpeg,image/png,image/webp"
                       (change)="onVariantImage($event)" />
              </div>
              <div class="dialog-actions">
                <button type="button" class="btn-quiet" (click)="closeCreate()">Annuler</button>
                <button type="submit" class="btn-primary" [disabled]="saving()">
                  {{ saving() ? 'Création…' : 'Créer la variante' }}
                </button>
              </div>
            </form>
          </div>
        </dialog>
      }

      <!-- ── Edit variant dialog ───────────────────────────────────────── -->
      @if (editTarget(); as target) {
        <dialog class="action-dialog" data-variant-edit aria-label="Modifier la variante" (close)="closeEdit()" (click)="onDialogBackdrop($event)">
          <div class="dialog-card">
            <div class="dialog-head">
              <div>
                <h2 class="dialog-title">Modifier la variante</h2>
                <p class="dialog-sub">{{ p.name }} · <span class="font-mono-refs">{{ target.reference }}</span></p>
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
                    @for (c of colors(); track c.id) {
                      <option [value]="c.id">{{ c.name }}</option>
                    }
                  </select>
                </label>
                <label class="field">
                  <span class="field-label">Taille</span>
                  <select formControlName="sizeId" class="login-input">
                    <option value="">—</option>
                    @for (s of sizes(); track s.id) {
                      <option [value]="s.id">{{ s.label }}</option>
                    }
                  </select>
                </label>
              </div>
              <label class="field">
                <span class="field-label">Référence <span class="field-opt">(unique)</span></span>
                <input formControlName="reference" class="login-input" autofocus />
              </label>
              <label class="field">
                <span class="field-label">Prix</span>
                <input formControlName="price" type="number" min="0" step="0.01" class="login-input" />
              </label>
              <div class="field">
                <span class="field-label">Photo de la variante <span class="field-opt">(optionnel)</span></span>
                <div class="variant-image-field">
                  @if (editVariantImageSrc(); as src) {
                    <span class="variant-thumb"><img [src]="src" alt="" /></span>
                  } @else {
                    <span class="variant-thumb variant-thumb--empty" aria-hidden="true">—</span>
                  }
                  <div class="flex flex-wrap items-center gap-1">
                    <button type="button" class="icon-action icon-action--framed" [disabled]="saving()"
                            (click)="variantEditFile.click()"
                            data-tip="Choisir une photo" aria-label="Choisir une photo pour la variante">
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                           stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <rect x="3" y="3" width="18" height="18" rx="2" />
                        <circle cx="9" cy="9" r="2" />
                        <path d="m21 15-4.5-4.5L7 21" />
                      </svg>
                    </button>
                    @if (variantPreview() || (target.imagePath && !variantRemoveImage())) {
                      <button type="button" class="icon-action icon-action--danger" [disabled]="saving()"
                              (click)="removeVariantImage()"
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
                  @if (target.imagePath && !variantRemoveImage()) {
                    Photo propre à cette variante.
                  } @else {
                    Photo produit utilisée par défaut.
                  }
                </p>
                <input #variantEditFile type="file" class="hidden" accept="image/jpeg,image/png,image/webp"
                       (change)="onVariantImage($event)" />
              </div>
              <div class="dialog-actions">
                <button type="button" class="btn-quiet" (click)="closeEdit()">Annuler</button>
                <button type="submit" class="btn-primary" [disabled]="saving()">
                  {{ saving() ? 'Enregistrement…' : 'Enregistrer' }}
                </button>
              </div>
            </form>
          </div>
        </dialog>
      }
    } @else {
      <p class="text-ink-subtle">Chargement…</p>
    }
  `,
})
export class ProductDetailPage {
  readonly id = input<string>();
  readonly api = inject(ProductsApi);
  private readonly catalogApi = inject(CatalogDataApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly product = signal<ProductView | null>(null);
  readonly colors = signal<ColorView[]>([]);
  readonly sizes = signal<SizeView[]>([]);
  readonly showVariant = signal(false);
  readonly uploading = signal(false);
  readonly saving = signal(false);
  readonly editTarget = signal<VariantView | null>(null);
  readonly pendingFile = signal<File | null>(null);
  readonly previewUrl = signal<string | null>(null);
  readonly variantImageFile = signal<File | null>(null);
  readonly variantPreview = signal<string | null>(null);
  readonly variantRemoveImage = signal(false);

  private readonly destroyRef = inject(DestroyRef);
  private readonly maxImageBytes = 5 * 1024 * 1024;
  private readonly allowedImageTypes = ['image/jpeg', 'image/png', 'image/webp'];

  readonly variantForm = this.fb.nonNullable.group({
    colorId: [''],
    sizeId: [''],
    reference: ['', []],
    price: [0, []],
  });

  readonly editForm = this.fb.nonNullable.group({
    colorId: [''],
    sizeId: [''],
    reference: ['', []],
    price: [0, []],
  });

  constructor() {
    this.catalogApi.colors().subscribe({ next: (v) => this.colors.set(v) });
    // Object URLs for the preview must be released, or the blob leaks.
    this.destroyRef.onDestroy(() => {
      this.revokePreview();
      this.revokeVariantPreview();
    });

    // Variant create/edit panels are native <dialog> elements: open them
    // modally when rendered (Esc, focus trap and inert page come for free).
    afterRenderEffect(() => {
      this.showVariant();
      this.editTarget();
      const root = this.host.nativeElement;
      for (const sel of ['dialog[data-variant-create]', 'dialog[data-variant-edit]']) {
        const dialog = root.querySelector<HTMLDialogElement>(sel);
        if (dialog && !dialog.open) dialog.showModal();
      }
    });

    // Freeze the page behind an open dialog.
    effect((onCleanup) => {
      const open = this.showVariant() || this.editTarget() !== null;
      if (typeof document === 'undefined') return;
      document.body.classList.toggle('no-scroll', open);
      onCleanup(() => document.body.classList.remove('no-scroll'));
    });
  }

  ngOnInit(): void {
    this.refresh();
  }

  /** A click on the dialog backdrop (outside the card) closes the dialog. */
  onDialogBackdrop(event: MouseEvent): void {
    const dialog = event.currentTarget as HTMLDialogElement | null;
    if (dialog && event.target === dialog) dialog.close();
  }

  private refresh(): void {
    if (!this.id()) return;
    this.api.get(this.id()!).subscribe({
      next: (p) => {
        this.product.set(p);
        if (p.sizeSystem !== 'NONE') {
          this.catalogApi.sizes(p.sizeSystem).subscribe({ next: (v) => this.sizes.set(v) });
        } else {
          this.sizes.set([]);
        }
      },
      error: (e) => this.toast.error(e?.message ?? 'Introuvable'),
    });
  }

  onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    // Reset so picking the same file twice still triggers (change).
    input.value = '';
    if (!file) return;
    // Mobile browsers occasionally report an empty MIME type; fall back to
    // the extension. The server still verifies the real magic bytes.
    const looksAllowed =
      this.allowedImageTypes.includes(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!looksAllowed) {
      this.toast.error('Format non supporté. Utilisez JPG, PNG ou WebP.');
      return;
    }
    if (file.size > this.maxImageBytes) {
      this.toast.error('Image trop lourde : 5 Mo maximum.');
      return;
    }
    this.revokePreview();
    this.pendingFile.set(file);
    this.previewUrl.set(URL.createObjectURL(file));
  }

  upload(): void {
    const file = this.pendingFile();
    if (!file || !this.id()) {
      this.toast.info('Choisissez une image');
      return;
    }
    this.uploading.set(true);
    this.api.uploadImage(this.id()!, file).subscribe({
      next: () => {
        this.uploading.set(false);
        this.cancelSelection();
        this.toast.success('Image envoyée');
        this.refresh();
      },
      error: (e) => {
        this.uploading.set(false);
        this.toast.error(e?.message ?? 'Échec envoi');
      },
    });
  }

  cancelSelection(): void {
    this.revokePreview();
    this.pendingFile.set(null);
    this.previewUrl.set(null);
  }

  formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} o`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  }

  private revokePreview(): void {
    const url = this.previewUrl();
    if (url) URL.revokeObjectURL(url);
  }

  async removeImage(): Promise<void> {
    const ok = await this.confirm.open({
      title: 'Retirer la photo du produit ?',
      message:
        'La photo sera supprimée définitivement du stockage. Les variantes sans photo ' +
        "n'auront plus de visuel de repli.",
      confirmLabel: 'Retirer la photo',
      danger: true,
    });
    if (!ok) return;
    this.api.deleteImage(this.id()!).subscribe({
      next: () => {
        this.toast.success('Image retirée');
        this.refresh();
      },
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }

  /** Product-level archive — kept here so the catalogue list can stay flat. */
  async toggleProduct(p: ProductView): Promise<void> {
    const archiving = p.isActive;
    const ok = await this.confirm.open({
      title: archiving ? `Archiver le produit « ${p.name} » ?` : `Restaurer le produit « ${p.name} » ?`,
      message: archiving
        ? "Le produit ne sera plus proposé dans le catalogue actif. Son stock et son historique sont conservés."
        : 'Le produit sera de nouveau proposé dans le catalogue actif.',
      note: archiving ? 'Vous pourrez le restaurer à tout moment.' : undefined,
      confirmLabel: archiving ? 'Archiver' : 'Restaurer',
      danger: archiving,
    });
    if (!ok) return;
    this.api.setStatus(p.id, { isActive: !p.isActive }).subscribe({
      next: () => {
        this.toast.success(p.isActive ? 'Produit archivé' : 'Produit restauré');
        this.refresh();
      },
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }

  toggleCreate(): void {
    if (this.showVariant()) {
      this.closeCreate();
      return;
    }
    this.closeEdit();
    this.clearVariantImage();
    this.showVariant.set(true);
  }

  closeCreate(): void {
    this.showVariant.set(false);
    this.clearVariantImage();
    this.variantForm.reset({ colorId: '', sizeId: '', reference: '', price: 0 });
  }

  async createVariant(): Promise<void> {
    if (this.saving()) return;
    const v = this.variantForm.getRawValue();
    const image = this.variantImageFile();
    this.saving.set(true);
    try {
      const created = await firstValueFrom(
        this.api.createVariant(this.id()!, {
          colorId: v.colorId || null,
          sizeId: v.sizeId || null,
          reference: v.reference.trim(),
          price: Number(v.price),
        }),
      );
      let imageSent = true;
      if (image) {
        try {
          await firstValueFrom(this.api.uploadVariantImage(created.id, image));
        } catch {
          imageSent = false;
        }
      }
      this.toast.success(imageSent ? 'Variante créée' : 'Variante créée — photo non envoyée');
      this.closeCreate();
      this.refresh();
    } catch (e: unknown) {
      const message =
        e && typeof e === 'object' && 'message' in e
          ? String((e as { message?: string }).message)
          : 'Échec de la création';
      this.toast.error(message);
    } finally {
      this.saving.set(false);
    }
  }

  openEdit(v: VariantView): void {
    // VariantView carries display names, not ids — resolve them from the
    // loaded catalogs. Unmatched values stay '' (= untouched on save).
    this.editForm.reset({
      colorId: this.colors().find((c) => c.name === v.color)?.id ?? '',
      sizeId: this.sizes().find((s) => s.label === v.size)?.id ?? '',
      reference: v.reference,
      price: v.price,
    });
    this.clearVariantImage();
    this.variantRemoveImage.set(false);
    this.editTarget.set(v);
    this.showVariant.set(false);
  }

  closeEdit(): void {
    this.editTarget.set(null);
    this.clearVariantImage();
    this.variantRemoveImage.set(false);
  }

  async saveEdit(): Promise<void> {
    const target = this.editTarget();
    if (!target || this.editForm.invalid || this.saving()) return;
    const v = this.editForm.getRawValue();
    const image = this.variantImageFile();
    const removeImage = this.variantRemoveImage();
    this.saving.set(true);
    try {
      await firstValueFrom(
        this.api.updateVariant(target.id, {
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
          await firstValueFrom(this.api.uploadVariantImage(target.id, image));
        } catch {
          imageSaved = false;
        }
      } else if (removeImage) {
        try {
          await firstValueFrom(this.api.deleteVariantImage(target.id));
        } catch {
          imageSaved = false;
        }
      }
      this.toast.success(imageSaved ? 'Variante modifiée' : 'Variante modifiée — photo non mise à jour');
      this.closeEdit();
      this.refresh();
    } catch (e: unknown) {
      const message =
        e && typeof e === 'object' && 'message' in e
          ? String((e as { message?: string }).message)
          : 'Échec de la modification';
      this.toast.error(message);
    } finally {
      this.saving.set(false);
    }
  }

  onVariantImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    const looksAllowed =
      this.allowedImageTypes.includes(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!looksAllowed) {
      this.toast.error('Format non supporté. Utilisez JPG, PNG ou WebP.');
      return;
    }
    if (file.size > this.maxImageBytes) {
      this.toast.error('Image trop lourde : 5 Mo maximum.');
      return;
    }
    this.revokeVariantPreview();
    this.variantImageFile.set(file);
    this.variantPreview.set(URL.createObjectURL(file));
    this.variantRemoveImage.set(false);
  }

  clearVariantImage(): void {
    this.revokeVariantPreview();
    this.variantImageFile.set(null);
    this.variantPreview.set(null);
    this.variantRemoveImage.set(false);
  }

  removeVariantImage(): void {
    this.clearVariantImage();
    this.variantRemoveImage.set(this.editTarget()?.imagePath != null);
  }

  /** Edit dialog preview: fresh selection, own variant photo, or product fallback. */
  editVariantImageSrc(): string | null {
    const preview = this.variantPreview();
    if (preview) return preview;
    if (this.variantRemoveImage()) return null;
    const target = this.editTarget();
    if (!target) return null;
    if (target.imagePath) return this.api.variantImageUrl(target.id, target.imagePath);
    const p = this.product();
    return p?.imagePath ? this.api.imageUrl(p.id, p.imagePath) : null;
  }

  private revokeVariantPreview(): void {
    const url = this.variantPreview();
    if (url) URL.revokeObjectURL(url);
  }

  async toggleVariant(v: VariantView): Promise<void> {
    const archiving = v.isActive;
    const ok = await this.confirm.open({
      title: archiving ? `Archiver la variante ${v.reference} ?` : `Restaurer la variante ${v.reference} ?`,
      message: archiving
        ? "Elle ne sera plus disponible à la vente ni dans le catalogue actif. Son stock et son historique sont conservés."
        : 'Elle redeviendra disponible à la vente et dans le catalogue actif.',
      note: archiving ? 'Vous pourrez la restaurer à tout moment.' : undefined,
      confirmLabel: archiving ? 'Archiver' : 'Restaurer',
      danger: archiving,
    });
    if (!ok) return;
    this.api.updateVariant(v.id, { isActive: !v.isActive }).subscribe({
      next: () => {
        this.toast.success(v.isActive ? 'Variante archivée' : 'Variante restaurée');
        this.refresh();
      },
      error: () => {},
    });
  }

  async removeVariant(v: VariantView): Promise<void> {
    const ok = await this.confirm.open({
      title: 'Supprimer cette variante ?',
      message:
        'La variante sera supprimée définitivement. ' +
        "Si elle a déjà du stock ou un historique, archivez-la à la place.",
      confirmLabel: 'Supprimer',
      danger: true,
    });
    if (!ok) return;
    this.api.deleteVariant(v.id).subscribe({
      next: () => {
        this.toast.success('Variante supprimée');
        if (this.editTarget()?.id === v.id) this.closeEdit();
        this.refresh();
      },
      error: () => {},
    });
  }
}
