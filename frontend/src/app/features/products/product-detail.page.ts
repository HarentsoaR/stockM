import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { ProductsApi, CatalogDataApi } from '../../core/services/products.api';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmService } from '../../shared/confirm-dialog';
import { ProductView, VariantView, ColorView, SizeView } from '../../core/models/catalog';
import { MoneyPipe } from '../../shared/pipes/money.pipe';

@Component({
  selector: 'app-product-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MoneyPipe],
  template: `
    @if (product(); as p) {
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <a routerLink="/products" class="text-sm text-ink-subtle no-underline hover:text-ink">← Catalogue</a>
          <h1 class="type-display mt-2 mb-0 text-[28px] text-ink">{{ p.name }}</h1>
          <p class="mt-1 mb-0 text-sm text-ink-subtle">{{ p.categoryName }} / {{ p.modelName }}</p>
          @if (p.description) {
            <p class="mt-2 mb-0 text-sm text-ink-muted">{{ p.description }}</p>
          }
        </div>
        <div class="flex flex-col items-end gap-2">
          @if (p.imagePath) {
            <img [src]="api.imageUrl(p.id, p.imagePath)" class="h-28 w-28 rounded-lg border border-hairline object-cover" alt="" />
          }
          <button mat-button type="button" (click)="toggleProduct(p)">
            {{ p.isActive ? 'Archiver le produit' : 'Restaurer le produit' }}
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

          <div class="flex flex-col gap-2">
            <p class="m-0 text-sm text-ink-muted">Choisissez un fichier ou prenez une photo depuis le téléphone.</p>
            @if (pendingFile(); as file) {
              <p class="m-0 text-[13px] text-ink-tertiary">{{ file.name }} · {{ formatSize(file.size) }}</p>
            }
            <div class="flex flex-wrap items-center gap-2">
              <button mat-stroked-button type="button" [disabled]="uploading()" (click)="fileInput.click()">
                Choisir une image
              </button>
              <button mat-stroked-button type="button" [disabled]="uploading()" (click)="cameraInput.click()">
                Prendre une photo
              </button>
              @if (pendingFile()) {
                <button mat-flat-button class="login-cta" type="button" [disabled]="uploading()" (click)="upload()">
                  {{ uploading() ? 'Envoi…' : 'Envoyer' }}
                </button>
                <button mat-button type="button" [disabled]="uploading()" (click)="cancelSelection()">Annuler</button>
              } @else if (p.imagePath) {
                <button mat-button type="button" (click)="removeImage()">Retirer</button>
              }
            </div>
          </div>
        </div>

        <input #fileInput type="file" class="hidden" accept="image/jpeg,image/png,image/webp" (change)="onFile($event)" />
        <input #cameraInput type="file" class="hidden" accept="image/*" capture="environment" (change)="onFile($event)" />
      </section>

      <section class="card mt-4 p-4">
        <div class="flex items-center justify-between">
          <h2 class="m-0 text-base text-ink">Variantes ({{ p.variants.length }})</h2>
          <button class="login-cta px-3 py-1 text-sm" (click)="toggleCreate()">
            {{ showVariant() ? 'Fermer' : 'Nouvelle variante' }}
          </button>
        </div>

        @if (showVariant()) {
          <form [formGroup]="variantForm" (ngSubmit)="createVariant()" class="mt-3 grid gap-3 sm:grid-cols-5">
            <label class="grid gap-1 text-[13px] text-ink-muted">Couleur
              <select formControlName="colorId" class="login-input">
                <option value="">—</option>
                @for (c of colors(); track c.id) {
                  <option [value]="c.id">{{ c.name }}</option>
                }
              </select>
            </label>
            <label class="grid gap-1 text-[13px] text-ink-muted">Taille {{ p.sizeSystem === 'NONE' ? '(aucune)' : '' }}
              <select formControlName="sizeId" class="login-input" [disabled]="p.sizeSystem === 'NONE'">
                <option value="">—</option>
                @for (s of sizes(); track s.id) {
                  <option [value]="s.id">{{ s.label }}</option>
                }
              </select>
            </label>
            <label class="grid gap-1 text-[13px] text-ink-muted">Référence (unique, 1–80)
              <input formControlName="reference" class="login-input" />
            </label>
            <label class="grid gap-1 text-[13px] text-ink-muted">Prix (≥ 0)
              <input formControlName="price" type="number" min="0" step="0.01" class="login-input" />
            </label>
            <div class="flex items-end"><button type="submit" mat-flat-button class="login-cta" [disabled]="variantForm.invalid">Créer</button></div>
          </form>
        }

        @if (editTarget(); as target) {
          <form [formGroup]="editForm" (ngSubmit)="saveEdit()" class="mt-3 grid gap-3 rounded-lg border border-hairline bg-surface-2 p-3 sm:grid-cols-5">
            <label class="grid gap-1 text-[13px] text-ink-muted">Couleur
              <select formControlName="colorId" class="login-input">
                <option value="">—</option>
                @for (c of colors(); track c.id) {
                  <option [value]="c.id">{{ c.name }}</option>
                }
              </select>
            </label>
            <label class="grid gap-1 text-[13px] text-ink-muted">Taille
              <select formControlName="sizeId" class="login-input" [disabled]="p.sizeSystem === 'NONE'">
                <option value="">—</option>
                @for (s of sizes(); track s.id) {
                  <option [value]="s.id">{{ s.label }}</option>
                }
              </select>
            </label>
            <label class="grid gap-1 text-[13px] text-ink-muted">Référence (unique, 1–80)
              <input formControlName="reference" class="login-input" />
            </label>
            <label class="grid gap-1 text-[13px] text-ink-muted">Prix (≥ 0)
              <input formControlName="price" type="number" min="0" step="0.01" class="login-input" />
            </label>
            <div class="flex items-end gap-2">
              <button type="submit" mat-flat-button class="login-cta" [disabled]="editForm.invalid || saving()">Enregistrer</button>
              <button type="button" mat-button (click)="editTarget.set(null)">Annuler</button>
            </div>
          </form>
        }

        <div class="mt-3 overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="text-left text-[12px] text-ink-tertiary">
                <th class="py-2 pr-3">Référence</th><th class="py-2 pr-3">Couleur</th><th class="py-2 pr-3">Taille</th>
                <th class="py-2 pr-3">Prix</th><th class="py-2 pr-3">Stock</th><th class="py-2 pr-3">Statut</th>
                <th class="py-2 pr-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (v of p.variants; track v.id) {
                <tr class="border-t border-hairline" [class.opacity-60]="!v.isActive">
                  <td class="py-2 pr-3 font-mono-refs text-ink">{{ v.reference }}</td>
                  <td class="py-2 pr-3">{{ v.color || '—' }}</td>
                  <td class="py-2 pr-3">{{ v.size || '—' }}</td>
                  <td class="py-2 pr-3">{{ v.price | appMoney }}</td>
                  <td class="py-2 pr-3">{{ v.stockQuantity }}</td>
                  <td class="py-2 pr-3"><span class="status-badge">{{ v.isActive ? 'Actif' : 'Archivé' }}</span></td>
                  <td class="py-2 pr-3">
                    <div class="flex flex-wrap gap-1">
                      <button mat-button (click)="openEdit(v)">Modifier</button>
                      <button mat-button (click)="toggleVariant(v)">{{ v.isActive ? 'Archiver' : 'Restaurer' }}</button>
                      <button mat-button (click)="removeVariant(v)">Supprimer</button>
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="7" class="py-6 text-center text-ink-tertiary">Aucune variante.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>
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

  readonly product = signal<ProductView | null>(null);
  readonly colors = signal<ColorView[]>([]);
  readonly sizes = signal<SizeView[]>([]);
  readonly showVariant = signal(false);
  readonly uploading = signal(false);
  readonly saving = signal(false);
  readonly editTarget = signal<VariantView | null>(null);
  readonly pendingFile = signal<File | null>(null);
  readonly previewUrl = signal<string | null>(null);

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
    this.destroyRef.onDestroy(() => this.revokePreview());
  }

  ngOnInit(): void {
    this.refresh();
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

  removeImage(): void {
    this.api.deleteImage(this.id()!).subscribe({
      next: () => {
        this.toast.success('Image retirée');
        this.refresh();
      },
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }

  /** Product-level archive — kept here so the catalogue list can stay flat. */
  toggleProduct(p: ProductView): void {
    this.api.setStatus(p.id, { isActive: !p.isActive }).subscribe({
      next: () => {
        this.toast.success(p.isActive ? 'Produit archivé' : 'Produit restauré');
        this.refresh();
      },
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }

  toggleCreate(): void {
    this.showVariant.update((v) => !v);
    if (this.showVariant()) this.editTarget.set(null);
  }

  createVariant(): void {
    const v = this.variantForm.getRawValue();
    this.api.createVariant(this.id()!, {
      colorId: v.colorId || null,
      sizeId: v.sizeId || null,
      reference: v.reference.trim(),
      price: Number(v.price),
    }).subscribe({
      next: () => {
        this.toast.success('Variante créée');
        this.variantForm.reset({ colorId: '', sizeId: '', reference: '', price: 0 });
        this.showVariant.set(false);
        this.refresh();
      },
      error: () => {},
    });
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
    this.editTarget.set(v);
    this.showVariant.set(false);
  }

  saveEdit(): void {
    const target = this.editTarget();
    if (!target || this.editForm.invalid) return;
    const v = this.editForm.getRawValue();
    this.saving.set(true);
    this.api.updateVariant(target.id, {
      colorId: v.colorId || null,
      sizeId: v.sizeId || null,
      reference: v.reference.trim(),
      price: Number(v.price),
      isActive: target.isActive,
    }).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.success('Variante modifiée');
        this.editTarget.set(null);
        this.refresh();
      },
      error: () => this.saving.set(false),
    });
  }

  toggleVariant(v: VariantView): void {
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
        if (this.editTarget()?.id === v.id) this.editTarget.set(null);
        this.refresh();
      },
      error: () => {},
    });
  }
}
