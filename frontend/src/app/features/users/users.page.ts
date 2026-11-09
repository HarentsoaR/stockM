import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { UsersApi } from '../../core/services/settings.api';
import { ToastService } from '../../core/services/toast.service';
import { UserView } from '../../core/models/settings';
import { UserRole } from '../../core/models/auth';
import { StoreDatePipe } from '../../shared/pipes/store-date.pipe';
import { Paginator } from '../../shared/pagination';
import { roleLabel as roleLabelOf } from '../../shared/labels';

@Component({
  selector: 'app-users',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatSelectModule, StoreDatePipe, Paginator],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="type-display m-0 text-[28px] text-ink">Utilisateurs</h1>
        <p class="mt-1 mb-0 text-sm text-ink-subtle">ADMIN uniquement. Impossible de désactiver le dernier administrateur.</p>
      </div>
      <button class="login-cta px-4 py-2 text-sm" (click)="showCreate.set(!showCreate())">
        {{ showCreate() ? 'Fermer' : 'Nouvel utilisateur' }}
      </button>
    </div>

    @if (showCreate()) {
      <section class="card mt-4 p-4">
        <form [formGroup]="createForm" (ngSubmit)="create()" class="grid gap-3 sm:grid-cols-2">
          <label class="grid gap-1 text-[13px] text-ink-muted">Identifiant (3–100) *
            <input formControlName="username" class="login-input" />
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted">Nom affiché
            <input formControlName="displayName" class="login-input" />
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted">Email
            <input formControlName="email" type="email" class="login-input" />
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted">Rôle
            <mat-select formControlName="role" panelClass="dark-panel">
              <mat-option value="ADMIN">Administrateur</mat-option>
              <mat-option value="MANAGER">Manager</mat-option>
              <mat-option value="CASHIER">Caissier</mat-option>
              <mat-option value="STOCK_MANAGER">Responsable stock</mat-option>
            </mat-select>
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted sm:col-span-2">Mot de passe (10–72) *
            <input formControlName="password" type="password" class="login-input" autocomplete="new-password" />
          </label>
          <div class="sm:col-span-2"><button type="submit" mat-flat-button class="login-cta" [disabled]="createForm.invalid">Créer</button></div>
        </form>
      </section>
    }

    <section class="card mt-4 p-4">
      <form [formGroup]="searchForm" class="flex gap-2">
        <input formControlName="search" class="login-input max-w-xs" placeholder="Recherche…" (input)="reload()" />
      </form>

      <div class="mt-3 overflow-x-auto">
        <table class="w-full text-sm table-stack">
          <thead>
            <tr class="text-left text-[12px] text-ink-tertiary">
              <th class="py-2 pr-3">Utilisateur</th><th class="py-2 pr-3">Rôle</th><th class="py-2 pr-3">Actif</th>
              <th class="py-2 pr-3">Créé</th><th class="py-2 pr-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            @for (u of items(); track u.id) {
              <tr class="border-t border-hairline" [class.opacity-60]="!u.enabled">
                <td class="py-2 pr-3 stack-full">
                  <strong class="text-ink">{{ u.displayName || u.username }}</strong>
                  <span class="block text-[12px] leading-4 text-ink-tertiary md:inline md:whitespace-nowrap">({{ u.username }} · {{ u.email || '—' }})</span>
                </td>
                <td class="py-2 pr-3"><span class="status-badge">{{ roleLabel(u.role) }}</span></td>
                <td class="py-2 pr-3 text-ink-muted">{{ u.enabled ? 'Actif' : 'Inactif' }}</td>
                <td class="py-2 pr-3 text-ink-muted stack-full text-[13px]">{{ u.createdAt | appDate:'date' }}</td>
                <td class="py-2 pr-3 stack-full">
                  <div class="flex flex-wrap gap-1">
                    <button mat-button (click)="openEdit(u)">Modifier</button>
                    <button mat-button (click)="toggleEnabled(u)">{{ u.enabled ? 'Désactiver' : 'Activer' }}</button>
                    <button mat-button (click)="resetPasswordInline(u)">Reset mot de passe</button>
                  </div>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="5" class="py-8 text-center text-ink-tertiary">Aucun utilisateur.</td></tr>
            }
          </tbody>
        </table>
      </div>

      <app-paginator
        [page]="page()" [totalPages]="totalPages()" [totalElements]="totalElements()"
        (goPage)="goToPage($event)" />
    </section>

    @if (editing(); as u) {
      <section class="card mt-4 p-4">
        <h2 class="m-0 text-base text-ink">Modifier {{ u.username }}</h2>
        <form [formGroup]="editForm" (ngSubmit)="saveEdit()" class="mt-3 grid gap-3 sm:grid-cols-2">
          <label class="grid gap-1 text-[13px] text-ink-muted">Nom affiché
            <input formControlName="displayName" class="login-input" />
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted">Email
            <input formControlName="email" type="email" class="login-input" />
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted">Rôle
            <mat-select formControlName="role" panelClass="dark-panel">
              <mat-option value="ADMIN">Administrateur</mat-option>
              <mat-option value="MANAGER">Manager</mat-option>
              <mat-option value="CASHIER">Caissier</mat-option>
              <mat-option value="STOCK_MANAGER">Responsable stock</mat-option>
            </mat-select>
          </label>
          <label class="flex items-end gap-2 text-sm text-ink-muted">
            <input type="checkbox" formControlName="enabled" /> Actif
          </label>
          <div class="flex gap-2 sm:col-span-2">
            <button type="submit" mat-flat-button class="login-cta">Enregistrer</button>
            <button type="button" mat-button (click)="editing.set(null)">Annuler</button>
          </div>
        </form>
      </section>
    }

    @if (resetTarget(); as u) {
      <section class="card mt-4 p-4">
        <h2 class="m-0 text-base text-ink">Réinitialiser le mot de passe — {{ u.username }}</h2>
        <form [formGroup]="resetForm" (ngSubmit)="savePasswordReset()" class="mt-3 flex flex-wrap items-end gap-3">
          <label class="grid gap-1 text-[13px] text-ink-muted">Nouveau mot de passe (10–72)
            <input formControlName="newPassword" type="password" class="login-input w-64" autocomplete="new-password" />
          </label>
          <button type="submit" mat-flat-button class="login-cta" [disabled]="resetForm.invalid">Réinitialiser</button>
          <button type="button" mat-button (click)="resetTarget.set(null)">Annuler</button>
        </form>
      </section>
    }
  `,
})
export class UsersPage {
  private readonly api = inject(UsersApi);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  readonly items = signal<UserView[]>([]);
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly showCreate = signal(false);
  readonly editing = signal<UserView | null>(null);
  readonly resetTarget = signal<UserView | null>(null);

  readonly searchForm = this.fb.nonNullable.group({ search: [''] });

  readonly createForm = this.fb.nonNullable.group({
    username: ['', []],
    displayName: [''],
    email: [''],
    role: ['CASHIER' as UserRole],
    password: ['', []],
  });

  readonly editForm = this.fb.nonNullable.group({
    displayName: [''],
    email: [''],
    role: ['CASHIER' as UserRole],
    enabled: [true],
  });

  readonly resetForm = this.fb.nonNullable.group({ newPassword: ['', []] });

  constructor() {
    this.reload();
  }

  reload(): void {
    this.api.list({ search: this.searchForm.value.search || undefined }, { page: this.page(), size: 20 }).subscribe({
      next: (res) => {
        // The backend returns a bare array on this endpoint (not a PageResponse);
        // accept both shapes so the table never shows a false "empty" state.
        const raw = res as unknown as UserView[] | { items: UserView[] };
        const list = Array.isArray(raw) ? raw : (raw as { items: UserView[] }).items ?? [];
        this.items.set(list);
        this.totalElements.set(list.length);
        this.page.set(0);
        this.totalPages.set(1);
      },
      error: () => {},
    });
  }

  goToPage(p: number): void {
    this.page.set(p);
    this.reload();
  }

  /** Wire enum → French display label (shared helper, display only). */
  roleLabel(role: string): string {
    return roleLabelOf(role);
  }

  create(): void {
    const v = this.createForm.getRawValue();
    this.api.create({
      username: v.username.trim(),
      displayName: v.displayName || null,
      email: v.email || null,
      role: v.role,
      password: v.password,
    }).subscribe({
      next: () => {
        this.toast.success('Utilisateur créé');
        this.showCreate.set(false);
        this.createForm.reset({ username: '', displayName: '', email: '', role: 'CASHIER', password: '' });
        this.reload();
      },
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }

  openEdit(u: UserView): void {
    this.editing.set(u);
    this.editForm.reset({ displayName: u.displayName ?? '', email: u.email ?? '', role: u.role, enabled: u.enabled });
  }

  saveEdit(): void {
    const u = this.editing();
    if (!u) return;
    const v = this.editForm.getRawValue();
    this.api.update(u.id, {
      displayName: v.displayName || null,
      email: v.email || null,
      role: v.role,
      enabled: v.enabled,
    }).subscribe({
      next: () => {
        this.toast.success('Utilisateur mis à jour');
        this.editing.set(null);
        this.reload();
      },
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }

  toggleEnabled(u: UserView): void {
    this.api.update(u.id, { enabled: !u.enabled }).subscribe({
      next: () => {
        this.toast.success(u.enabled ? 'Désactivé' : 'Activé');
        this.reload();
      },
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }

  resetPasswordInline(u: UserView): void {
    this.resetTarget.set(u);
    this.resetForm.reset({ newPassword: '' });
  }

  savePasswordReset(): void {
    const u = this.resetTarget();
    if (!u) return;
    const v = this.resetForm.getRawValue();
    this.api.resetPassword(u.id, v.newPassword).subscribe({
      next: () => {
        this.toast.success('Mot de passe réinitialisé');
        this.resetTarget.set(null);
      },
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }
}
