import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { ProductsApi, CatalogDataApi } from '../../core/services/products.api';
import { ToastService } from '../../core/services/toast.service';
import { ProductView, VariantView, ColorView, SizeView, CategoryView } from '../../core/models/catalog';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { StoreDatePipe } from '../../shared/pipes/store-date.pipe';

@Component({
  selector: 'app-product-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MoneyPipe],
  template: `
    @if (product(); as p) {
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <a routerLink="/products" class="text-sm text-ink-subtle no-underline hover:text-ink">← Produits</a>
          <h1 class="type-display mt-2 mb-0 text-[28px] text-ink">{{ p.name }}</h1>
          <p class="mt-1 mb-0 text-sm text-ink-subtle">{{ p.categoryName }} / {{ p.modelName }} — système {{ p.sizeSystem }}</p>
          @if (p.description) {
            <p class="mt-2 mb-0 text-sm text-ink-muted">{{ p.description }}</p>
          }
        </div>
        @if (p.imagePath) {
          <img [src]="api.imageUrl(p.id)" class="h-28 w-28 rounded-lg border border-hairline object-cover" alt="" />
        }
      </div>

      <section class="card mt-4 p-4">
        <h2 class="m-0 text-base text-ink">Image</h2>
        <div class="mt-2 flex flex-wrap items-center gap-3">
          <input type="file" accept="image/jpeg,image/png,image/webp" (change)="onFile($event)" />
          <button mat-button [disabled]="uploading()" (click)="upload()">Envoyer (JPG/PNG/WebP ≤ 5 Mo)</button>
          @if (p.imagePath) {
            <button mat-button (click)="removeImage()">Retirer</button>
          }
        </div>
      </section>

      <section class="card mt-4 p-4">
        <div class="flex items-center justify-between">
          <h2 class="m-0 text-base text-ink">Variantes ({{ p.variants.length }})</h2>
          <button class="login-cta px-3 py-1 text-sm" (click)="showVariant.set(!showVariant())">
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

        <div class="mt-3 overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="text-left text-[12px] text-ink-tertiary">
                <th class="py-2 pr-3">Référence</th><th class="py-2 pr-3">Couleur</th><th class="py-2 pr-3">Taille</th>
                <th class="py-2 pr-3">Prix</th><th class="py-2 pr-3">Stock</th><th class="py-2 pr-3">Statut</th>
              </tr>
            </thead>
            <tbody>
              @for (v of p.variants; track v.id) {
                <tr class="border-t border-hairline">
                  <td class="py-2 pr-3 font-mono-refs text-ink">{{ v.reference }}</td>
                  <td class="py-2 pr-3">{{ v.color || '—' }}</td>
                  <td class="py-2 pr-3">{{ v.size || '—' }}</td>
                  <td class="py-2 pr-3">{{ v.price | appMoney }}</td>
                  <td class="py-2 pr-3">{{ v.stockQuantity }}</td>
                  <td class="py-2 pr-3"><span class="status-badge">{{ v.isActive ? 'Actif' : 'Archivé' }}</span></td>
                </tr>
              } @empty {
                <tr><td colspan="6" class="py-6 text-center text-ink-tertiary">Aucune variante.</td></tr>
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
  private readonly fb = inject(FormBuilder);

  readonly product = signal<ProductView | null>(null);
  readonly colors = signal<ColorView[]>([]);
  readonly sizes = signal<SizeView[]>([]);
  readonly showVariant = signal(false);
  readonly uploading = signal(false);

  private file: File | null = null;

  readonly variantForm = this.fb.nonNullable.group({
    colorId: [''],
    sizeId: [''],
    reference: ['', []],
    price: [0, []],
  });

  constructor() {
    this.catalogApi.colors().subscribe({ next: (v) => this.colors.set(v) });
    this.catalogApi.categories().subscribe({
      next: () => {},
      error: () => {},
    });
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
    this.file = input.files?.[0] ?? null;
  }

  upload(): void {
    if (!this.file || !this.id()) {
      this.toast.info('Choisissez une image');
      return;
    }
    this.uploading.set(true);
    this.api.uploadImage(this.id()!, this.file).subscribe({
      next: () => {
        this.uploading.set(false);
        this.toast.success('Image envoyée');
        this.refresh();
      },
      error: (e) => {
        this.uploading.set(false);
        this.toast.error(e?.message ?? 'Échec envoi');
      },
    });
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
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }
}
