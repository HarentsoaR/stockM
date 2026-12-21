import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { CatalogDataApi } from '../../core/services/products.api';
import { ToastService } from '../../core/services/toast.service';
import { CategoryView, ColorView, ModelView, SizeView, SizeSystem } from '../../core/models/catalog';
import { ConfirmService } from '../../shared/confirm-dialog';

@Component({
  selector: 'app-catalog-data',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule],
  template: `
    <h1 class="type-display m-0 text-[28px] text-ink">Données de référence</h1>
    <p class="mt-1 text-sm text-ink-subtle">Catégories, modèles, couleurs et tailles.</p>

    <div class="mt-5 grid gap-6 lg:grid-cols-2">
      <section class="card p-5">
        <h2 class="m-0 text-base text-ink">Catégories</h2>
        <ul class="mt-4 divide-y divide-[var(--color-hairline)]">
          @for (c of categories(); track c.id) {
            <li class="flex items-center justify-between gap-3 py-3 text-sm">
              <span>{{ c.name }} <span class="text-ink-tertiary">({{ c.code }}, {{ systemLabel(c.sizeSystem) }})</span></span>
              <span class="flex items-center gap-2">
                <span class="status-badge">{{ c.isActive ? 'Actif' : 'Archivé' }}</span>
                <button type="button" class="icon-action" (click)="toggleCategory(c)"
                        [attr.data-tip]="c.isActive ? 'Archiver' : 'Restaurer'"
                        [attr.aria-label]="(c.isActive ? 'Archiver la catégorie ' : 'Restaurer la catégorie ') + c.name">
                  @if (c.isActive) {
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
            </li>
          } @empty {
            <li class="py-4 text-center text-ink-tertiary">Aucune catégorie.</li>
          }
        </ul>
        <form [formGroup]="catForm" (ngSubmit)="createCategory()" class="mt-6 grid gap-3">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input formControlName="code" class="login-input" placeholder="Code * (ex. UPPER)" />
            <input formControlName="name" class="login-input" placeholder="Nom * (ex. Haut du corps)" />
            <select formControlName="sizeSystem" class="login-input">
              <option value="NONE">Aucune</option><option value="CLOTHING">Vêtement</option><option value="SHOE">Chaussure</option>
            </select>
            <label class="flex items-center gap-2 text-[13px] text-ink-muted">
              <input type="checkbox" formControlName="allowsColor" /> Couleur autorisée
            </label>
          </div>
          <div class="flex justify-end">
            <button type="submit" class="icon-action icon-action--framed" [disabled]="catForm.invalid"
                    data-tip="Ajouter la catégorie" aria-label="Ajouter la catégorie">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          </div>
        </form>
      </section>

      <section class="card p-5">
        <h2 class="m-0 text-base text-ink">Couleurs</h2>
        <div class="mt-3 flex flex-wrap gap-2">
          @for (c of colors(); track c.id) {
            <span class="status-badge">{{ c.name }}</span>
          } @empty {
            <span class="text-sm text-ink-tertiary">Aucune couleur.</span>
          }
        </div>
        <form [formGroup]="colorForm" (ngSubmit)="createColor()" class="mt-6 flex items-center gap-2">
          <input formControlName="name" class="login-input min-w-0 flex-1" placeholder="Nouvelle couleur *" />
          <button type="submit" class="icon-action icon-action--framed flex-none" [disabled]="colorForm.invalid"
                  data-tip="Ajouter une couleur" aria-label="Ajouter une couleur">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </form>
      </section>

      <section class="card p-5">
        <h2 class="m-0 text-base text-ink">Modèles</h2>
        @if (selectedCategoryId()) {
          <ul class="mt-4 divide-y divide-[var(--color-hairline)]">
            @for (m of models(); track m.id) {
              <li class="flex items-center justify-between gap-3 py-3 text-sm">
                <span>{{ m.name }}</span>
                <span class="flex items-center gap-2">
                  <span class="status-badge">{{ m.isActive ? 'Actif' : 'Archivé' }}</span>
                  <button type="button" class="icon-action" (click)="toggleModel(m)"
                          [attr.data-tip]="m.isActive ? 'Archiver' : 'Restaurer'"
                          [attr.aria-label]="(m.isActive ? 'Archiver le modèle ' : 'Restaurer le modèle ') + m.name">
                    @if (m.isActive) {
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
              </li>
            } @empty {
              <li class="py-4 text-center text-ink-tertiary">Sélectionnez une catégorie pour voir les modèles, ou créez-en un ci-dessous.</li>
            }
          </ul>
        }
        <form [formGroup]="modelForm" (ngSubmit)="createModel()" class="mt-6 grid gap-3">
          <select formControlName="categoryId" class="login-input" (change)="loadModelsFor($any($event.target).value)">
            <option value="">— Choisir une catégorie —</option>
            @for (c of categories(); track c.id) {
              <option [value]="c.id">{{ c.name }}</option>
            }
          </select>
          <input formControlName="name" class="login-input" placeholder="Nom du modèle *" />
          <div class="flex justify-end">
            <button type="submit" class="icon-action icon-action--framed" [disabled]="modelForm.invalid"
                    data-tip="Ajouter le modèle" aria-label="Ajouter le modèle">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          </div>
        </form>
      </section>

      <section class="card p-5">
        <h2 class="m-0 text-base text-ink">Tailles</h2>
        <div class="mt-3 flex flex-col gap-5">
          @for (system of systems; track system) {
            <div>
              <p class="mb-2 text-[12px] uppercase tracking-wide text-ink-tertiary">{{ systemLabel(system) }}</p>
              <div class="flex flex-wrap gap-2">
                @for (s of sizesFor(system)(); track s.id) {
                  <span class="status-badge">{{ s.label }}</span>
                } @empty {
                  <span class="text-sm text-ink-tertiary">Aucune</span>
                }
              </div>
            </div>
          }
        </div>
        <form [formGroup]="sizeForm" (ngSubmit)="createSize()" class="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-center">
          <select formControlName="system" class="login-input">
            <option value="CLOTHING">Vêtement</option><option value="SHOE">Chaussure</option>
          </select>
          <input formControlName="label" class="login-input" placeholder="Taille * (ex. M, 42)" />
          <button type="submit" class="icon-action icon-action--framed justify-self-end sm:justify-self-auto" [disabled]="sizeForm.invalid"
                  data-tip="Ajouter une taille" aria-label="Ajouter une taille">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </form>
      </section>
    </div>
  `,
})
export class CatalogDataPage {
  private readonly api = inject(CatalogDataApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  /** Wire enum → French label (values stay English on the wire). */
  systemLabel(system: string): string {
    return system === 'CLOTHING' ? 'Vêtement' : system === 'SHOE' ? 'Chaussure' : 'Aucune';
  }

  readonly categories = signal<CategoryView[]>([]);
  readonly colors = signal<ColorView[]>([]);
  readonly models = signal<ModelView[]>([]);
  readonly sizesClothing = signal<SizeView[]>([]);
  readonly sizesShoe = signal<SizeView[]>([]);
  readonly selectedCategoryId = signal<string>('');

  readonly systems: SizeSystem[] = ['CLOTHING', 'SHOE'];

  readonly catForm = this.fb.nonNullable.group({
    code: ['', []],
    name: ['', []],
    sizeSystem: ['NONE' as SizeSystem],
    allowsColor: [true],
  });
  readonly colorForm = this.fb.nonNullable.group({ name: ['', []] });
  readonly modelForm = this.fb.nonNullable.group({ categoryId: ['', []], name: ['', []] });
  readonly sizeForm = this.fb.nonNullable.group({ system: ['CLOTHING' as SizeSystem], label: ['', []] });

  constructor() {
    this.refresh();
  }

  refresh(): void {
    this.api.categories().subscribe({ next: (v) => this.categories.set(v) });
    this.api.colors().subscribe({ next: (v) => this.colors.set(v) });
    this.api.sizes('CLOTHING').subscribe({ next: (v) => this.sizesClothing.set(v) });
    this.api.sizes('SHOE').subscribe({ next: (v) => this.sizesShoe.set(v) });
  }

  sizesFor(system: SizeSystem) {
    return system === 'SHOE' ? this.sizesShoe : this.sizesClothing;
  }

  loadModelsFor(categoryId: string): void {
    this.selectedCategoryId.set(categoryId);
    if (!categoryId) {
      this.models.set([]);
      return;
    }
    this.api.models(categoryId).subscribe({ next: (v) => this.models.set(v) });
  }

  createCategory(): void {
    const v = this.catForm.getRawValue();
    this.api.createCategory({ code: v.code.trim(), name: v.name.trim(), sizeSystem: v.sizeSystem, allowsColor: v.allowsColor }).subscribe({
      next: () => {
        this.toast.success('Catégorie créée');
        this.catForm.reset({ code: '', name: '', sizeSystem: 'NONE', allowsColor: true });
        this.refresh();
      },
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }

  createColor(): void {
    const name = this.colorForm.value.name?.trim() ?? '';
    this.api.createColor({ name }).subscribe({
      next: () => {
        this.toast.success('Couleur créée');
        this.colorForm.reset({ name: '' });
        this.refresh();
      },
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }

  createModel(): void {
    const v = this.modelForm.getRawValue();
    this.api.createModel({ categoryId: v.categoryId, name: v.name.trim() }).subscribe({
      next: () => {
        this.toast.success('Modèle créé');
        this.modelForm.reset({ categoryId: '', name: '' });
        this.loadModelsFor(v.categoryId);
      },
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }

  createSize(): void {
    const v = this.sizeForm.getRawValue();
    this.api.createSize({ system: v.system, label: v.label.trim() }).subscribe({
      next: () => {
        this.toast.success('Taille créée');
        this.sizeForm.reset({ system: 'CLOTHING', label: '' });
        this.refresh();
      },
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }

  async toggleCategory(c: CategoryView): Promise<void> {
    const archiving = c.isActive;
    const ok = await this.confirm.open({
      title: archiving ? `Archiver la catégorie « ${c.name} » ?` : `Restaurer la catégorie « ${c.name} » ?`,
      message: archiving
        ? "Elle ne sera plus proposée pour les nouveaux produits. Les produits existants et leur historique sont conservés."
        : 'Elle redeviendra disponible pour les nouveaux produits.',
      confirmLabel: archiving ? 'Archiver' : 'Restaurer',
      danger: archiving,
    });
    if (!ok) return;
    this.api.setCategoryStatus(c.id, !c.isActive).subscribe({
      next: () => {
        this.toast.success(c.isActive ? 'Archivée' : 'Restaurée');
        this.refresh();
      },
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }

  async toggleModel(m: ModelView): Promise<void> {
    const archiving = m.isActive;
    const ok = await this.confirm.open({
      title: archiving ? `Archiver le modèle « ${m.name} » ?` : `Restaurer le modèle « ${m.name} » ?`,
      message: archiving
        ? "Il ne sera plus proposé pour les nouveaux produits. Les produits existants et leur historique sont conservés."
        : 'Il redeviendra disponible pour les nouveaux produits.',
      confirmLabel: archiving ? 'Archiver' : 'Restaurer',
      danger: archiving,
    });
    if (!ok) return;
    this.api.setModelStatus(m.id, !m.isActive).subscribe({
      next: () => this.loadModelsFor(this.selectedCategoryId()),
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }
}
