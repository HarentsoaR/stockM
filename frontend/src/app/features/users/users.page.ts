import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  DestroyRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { UsersApi } from '../../core/services/settings.api';
import { ConfirmService } from '../../shared/confirm-dialog';
import { ToastService } from '../../core/services/toast.service';
import { UserView } from '../../core/models/settings';
import { UserRole } from '../../core/models/auth';
import { StoreDatePipe } from '../../shared/pipes/store-date.pipe';
import { Paginator } from '../../shared/pagination';
import { roleLabel as roleLabelOf } from '../../shared/labels';

interface RoleOption {
  value: UserRole;
  label: string;
  hint: string;
}

/**
 * Users administration (ADMIN). The table is icon-action first (edit,
 * enable/disable, reset password) with tooltips; creation, edition and
 * password reset open in native modal <dialog> sheets so the list stays
 * in place on phones.
 */
@Component({
  selector: 'app-users',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, StoreDatePipe, Paginator],
  styles: `
    .users-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px 16px;
    }
    .search-box {
      position: relative;
      flex: 1 1 220px;
      max-width: 340px;
    }
    .search-box > svg {
      position: absolute;
      left: 11px;
      top: 50%;
      transform: translateY(-50%);
      color: var(--color-ink-tertiary);
      pointer-events: none;
    }
    .search-box .login-input {
      padding-left: 34px;
      padding-right: 38px;
    }
    .search-clear {
      position: absolute;
      right: 3px;
      top: 50%;
      transform: translateY(-50%);
      width: 32px;
      height: 32px;
    }
    .search-clear:active {
      transform: translateY(-50%) scale(0.94);
    }
    .user-name {
      display: block;
      font-weight: 700;
      color: var(--color-ink);
    }
    .user-handle {
      display: block;
      margin-top: 1px;
      font-size: 12px;
      line-height: 1.4;
      color: var(--color-ink-tertiary);
      overflow-wrap: anywhere;
    }
    .check-row {
      display: flex;
      align-items: flex-start;
      gap: 9px;
      font-size: 13px;
      line-height: 1.45;
      color: var(--color-ink-muted);
      cursor: pointer;
    }
    .check-row input[type='checkbox'] {
      flex: none;
      width: 16px;
      height: 16px;
      margin-top: 1px;
      accent-color: var(--color-primary);
    }
    .role-hint {
      margin: 0;
      font-size: 11.5px;
      line-height: 1.45;
      color: var(--color-ink-tertiary);
    }

    /* Phones: each account becomes a compact card — identity left, row
       actions top-right, role/status/date on a second line. */
    @media (max-width: 639px) {
      table, thead, tbody, tr, td { display: block; }
      thead { display: none; }
      tbody tr {
        display: grid;
        grid-template-columns: auto auto minmax(0, 1fr) auto;
        column-gap: 8px;
        row-gap: 8px;
        padding: 13px 0;
        border-top: 1px solid var(--color-hairline);
      }
      tbody tr > td { padding: 0; min-width: 0; }
      .c-user { grid-column: 1 / 4; grid-row: 1; }
      .c-actions { grid-column: 4; grid-row: 1; justify-self: end; align-self: start; }
      .c-role { grid-column: 1; grid-row: 2; }
      .c-enabled { grid-column: 2; grid-row: 2; }
      .c-created { grid-column: 3 / 5; grid-row: 2; justify-self: end; align-self: center; font-size: 12px; }
      .row-actions { gap: 2px; }
      .row-actions .icon-action { width: 38px; height: 38px; border-radius: 10px; }
    }
  `,
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="type-display m-0 text-[28px] text-ink">Utilisateurs</h1>
        <p class="mt-1 mb-0 text-sm text-ink-subtle">Gérez les comptes, les rôles et les accès.</p>
      </div>
      <button type="button" class="login-cta px-4 py-2 text-sm" (click)="openCreate()">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        Nouvel utilisateur
      </button>
    </div>

    <section class="card mt-4 p-4">
      <div class="users-toolbar">
        <form [formGroup]="searchForm" class="search-box" role="search" (ngSubmit)="$event.preventDefault()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input formControlName="search" class="login-input" placeholder="Rechercher un utilisateur…"
                 aria-label="Rechercher un utilisateur" (input)="onSearchInput($event)" />
          @if (searchText()) {
            <button type="button" class="icon-action search-clear" (click)="clearSearch()"
                    data-tip="Effacer la recherche" aria-label="Effacer la recherche">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          }
        </form>
        @if (!loading()) {
          <span class="text-[12.5px] text-ink-tertiary" aria-live="polite">
            {{ totalElements() }} compte{{ totalElements() > 1 ? 's' : '' }} · {{ activeCount() }} actif{{ activeCount() > 1 ? 's' : '' }}@if (searchText().trim()) { · filtre « {{ searchText().trim() }} » }
          </span>
        }
      </div>

      <div class="mt-3 overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="text-left text-[12px] text-ink-tertiary">
              <th class="py-2 pr-3">Utilisateur</th>
              <th class="py-2 pr-3">Rôle</th>
              <th class="py-2 pr-3">Statut</th>
              <th class="py-2 pr-3">Créé le</th>
              <th class="w-[148px] py-2 pr-1 text-right"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            @for (u of items(); track u.id) {
              <tr class="border-t border-hairline" [class.opacity-60]="!u.enabled">
                <td class="c-user py-2.5 pr-3">
                  <span class="user-name">{{ u.displayName || u.username }}</span>
                  <span class="user-handle">
                    &#64;{{ u.username }}@if (u.email) { · {{ u.email }} }
                  </span>
                </td>
                <td class="c-role py-2.5 pr-3"><span class="status-badge">{{ roleLabel(u.role) }}</span></td>
                <td class="c-enabled py-2.5 pr-3">
                  <span class="status-badge"
                        [class.status-badge--success]="u.enabled"
                        [class.status-badge--neutral]="!u.enabled">
                    {{ u.enabled ? 'Actif' : 'Désactivé' }}
                  </span>
                </td>
                <td class="c-created py-2.5 pr-3 text-[13px] text-ink-muted">{{ u.createdAt | appDate:'date' }}</td>
                <td class="c-actions py-2.5 pr-1 text-right">
                  <div class="row-actions">
                    <button type="button" class="icon-action" (click)="openEdit(u)"
                            aria-haspopup="dialog" data-tip="Modifier"
                            [attr.aria-label]="'Modifier ' + (u.displayName || u.username)">
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                           stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                      </svg>
                    </button>
                    <button type="button" class="icon-action" [class.icon-action--danger]="u.enabled"
                            (click)="toggleEnabled(u)"
                            [attr.data-tip]="u.enabled ? 'Désactiver' : 'Activer'"
                            [attr.aria-label]="(u.enabled ? 'Désactiver le compte de ' : 'Activer le compte de ') + (u.displayName || u.username)">
                      @if (u.enabled) {
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                             stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                          <circle cx="9" cy="7" r="4" />
                          <path d="M17 11h5" />
                        </svg>
                      } @else {
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                             stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                          <circle cx="9" cy="7" r="4" />
                          <path d="M19 8v6M16 11h6" />
                        </svg>
                      }
                    </button>
                    <button type="button" class="icon-action" (click)="openReset(u)"
                            aria-haspopup="dialog" data-tip="Réinitialiser le mot de passe"
                            [attr.aria-label]="'Réinitialiser le mot de passe de ' + (u.displayName || u.username)">
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                           stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4" />
                        <path d="m21 2-9.6 9.6" />
                        <circle cx="7.5" cy="15.5" r="5.5" />
                      </svg>
                    </button>
                  </div>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="5" class="py-10 text-center text-ink-tertiary">
                  @if (loading()) {
                    Chargement…
                  } @else {
                    <svg class="mx-auto mb-2" width="36" height="36" viewBox="0 0 24 24" fill="none"
                         stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                      <path d="M19 8v6M16 11h6" />
                    </svg>
                    <p class="m-0 text-sm">Aucun utilisateur trouvé.</p>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <app-paginator
        [page]="page()" [totalPages]="totalPages()" [totalElements]="totalElements()"
        (goPage)="goToPage($event)" />
    </section>

    <!-- ── Create user dialog ─────────────────────────────────────────── -->
    @if (showCreate()) {
      <dialog class="action-dialog" data-user-create aria-label="Nouvel utilisateur"
              (close)="showCreate.set(false)" (click)="onDialogBackdrop($event)">
        <div class="dialog-card">
          <div class="dialog-head">
            <div>
              <h2 class="dialog-title">Nouvel utilisateur</h2>
              <p class="dialog-sub">Créez un compte et choisissez son niveau d'accès.</p>
            </div>
            <button type="button" class="icon-action dialog-close" (click)="showCreate.set(false)"
                    aria-label="Fermer" data-tip="Fermer">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          <form [formGroup]="createForm" (ngSubmit)="create()" class="dialog-body">
            <div class="field-row">
              <label class="field">
                <span class="field-label">Identifiant *</span>
                <input formControlName="username" class="login-input" autocomplete="off"
                       placeholder="Ex. m.rabe" autofocus />
                @if (invalid(createForm.controls.username)) {
                  <p class="field-error">3 à 100 caractères requis.</p>
                }
              </label>
              <label class="field">
                <span class="field-label">Nom affiché <span class="field-opt">(optionnel)</span></span>
                <input formControlName="displayName" class="login-input" placeholder="Ex. Miora Rabe" />
              </label>
            </div>
            <label class="field">
              <span class="field-label">Email <span class="field-opt">(optionnel)</span></span>
              <input formControlName="email" type="email" class="login-input" placeholder="nom@exemple.mg" />
              @if (invalid(createForm.controls.email)) {
                <p class="field-error">Adresse email invalide.</p>
              }
            </label>
            <div class="field">
              <span class="field-label">Rôle</span>
              <div class="seg seg--fill" role="group" aria-label="Rôle">
                @for (r of roles; track r.value) {
                  <button type="button" class="seg-btn"
                          [class.seg-btn--active]="createForm.controls.role.value === r.value"
                          [attr.aria-pressed]="createForm.controls.role.value === r.value"
                          (click)="createForm.controls.role.setValue(r.value)">{{ r.label }}</button>
                }
              </div>
              <p class="role-hint">{{ roleHint(createForm.controls.role.value) }}</p>
            </div>
            <div class="field">
              <label class="field-label" for="create-password">Mot de passe *</label>
              <span class="input-affix">
                <input id="create-password" formControlName="password"
                       [type]="showCreatePassword() ? 'text' : 'password'" class="login-input"
                       autocomplete="new-password" placeholder="10 caractères minimum" />
                <button type="button" class="icon-action" (click)="showCreatePassword.set(!showCreatePassword())"
                        [attr.data-tip]="showCreatePassword() ? 'Masquer' : 'Afficher'"
                        [attr.aria-label]="showCreatePassword() ? 'Masquer le mot de passe' : 'Afficher le mot de passe'">
                  @if (showCreatePassword()) {
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                         stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
                      <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
                      <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
                      <path d="m2 2 20 20" />
                    </svg>
                  } @else {
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                         stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  }
                </button>
              </span>
              @if (invalid(createForm.controls.password)) {
                <p class="field-error">Le mot de passe doit contenir entre 10 et 72 caractères.</p>
              } @else {
                <p class="field-hint">10 à 72 caractères. L'utilisateur pourra le changer depuis « Mon compte ».</p>
              }
            </div>
            <div class="dialog-actions">
              <button type="button" class="btn-quiet" (click)="showCreate.set(false)">Annuler</button>
              <button type="submit" class="btn-primary" [disabled]="createForm.invalid || creating()">
                {{ creating() ? 'Création…' : 'Créer l’utilisateur' }}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    }

    <!-- ── Edit user dialog ───────────────────────────────────────────── -->
    @if (editing(); as u) {
      <dialog class="action-dialog" data-user-edit aria-label="Modifier l’utilisateur"
              (close)="editing.set(null)" (click)="onDialogBackdrop($event)">
        <div class="dialog-card">
          <div class="dialog-head">
            <div>
              <h2 class="dialog-title">Modifier l’utilisateur</h2>
              <p class="dialog-sub">{{ u.displayName || u.username }} · &#64;{{ u.username }}</p>
            </div>
            <button type="button" class="icon-action dialog-close" (click)="editing.set(null)"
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
                <span class="field-label">Nom affiché</span>
                <input formControlName="displayName" class="login-input" />
              </label>
              <label class="field">
                <span class="field-label">Email</span>
                <input formControlName="email" type="email" class="login-input" />
                @if (invalid(editForm.controls.email)) {
                  <p class="field-error">Adresse email invalide.</p>
                }
              </label>
            </div>
            <div class="field">
              <span class="field-label">Rôle</span>
              <div class="seg seg--fill" role="group" aria-label="Rôle">
                @for (r of roles; track r.value) {
                  <button type="button" class="seg-btn"
                          [class.seg-btn--active]="editForm.controls.role.value === r.value"
                          [attr.aria-pressed]="editForm.controls.role.value === r.value"
                          (click)="editForm.controls.role.setValue(r.value)">{{ r.label }}</button>
                }
              </div>
              <p class="role-hint">{{ roleHint(editForm.controls.role.value) }}</p>
            </div>
            <label class="check-row">
              <input type="checkbox" formControlName="enabled" />
              <span>Compte actif — l'utilisateur peut se connecter et encaisser.</span>
            </label>
            <div class="dialog-actions">
              <button type="button" class="btn-quiet" (click)="editing.set(null)">Annuler</button>
              <button type="submit" class="btn-primary" [disabled]="editForm.invalid || savingEdit()">
                {{ savingEdit() ? 'Enregistrement…' : 'Enregistrer' }}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    }

    <!-- ── Reset password dialog ──────────────────────────────────────── -->
    @if (resetTarget(); as u) {
      <dialog class="action-dialog" data-user-reset aria-label="Réinitialiser le mot de passe"
              (close)="resetTarget.set(null)" (click)="onDialogBackdrop($event)">
        <div class="dialog-card">
          <div class="dialog-head">
            <div>
              <h2 class="dialog-title">Réinitialiser le mot de passe</h2>
              <p class="dialog-sub">{{ u.displayName || u.username }} · &#64;{{ u.username }}</p>
            </div>
            <button type="button" class="icon-action dialog-close" (click)="resetTarget.set(null)"
                    aria-label="Fermer" data-tip="Fermer">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          <form [formGroup]="resetForm" (ngSubmit)="savePasswordReset()" class="dialog-body">
            <div class="field">
              <label class="field-label" for="reset-password">Nouveau mot de passe *</label>
              <span class="input-affix">
                <input id="reset-password" formControlName="newPassword"
                       [type]="showResetPassword() ? 'text' : 'password'" class="login-input"
                       autocomplete="new-password" placeholder="10 caractères minimum" autofocus />
                <button type="button" class="icon-action" (click)="showResetPassword.set(!showResetPassword())"
                        [attr.data-tip]="showResetPassword() ? 'Masquer' : 'Afficher'"
                        [attr.aria-label]="showResetPassword() ? 'Masquer le mot de passe' : 'Afficher le mot de passe'">
                  @if (showResetPassword()) {
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                         stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
                      <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
                      <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
                      <path d="m2 2 20 20" />
                    </svg>
                  } @else {
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                         stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  }
                </button>
              </span>
              @if (invalid(resetForm.controls.newPassword)) {
                <p class="field-error">10 à 72 caractères requis.</p>
              } @else {
                <p class="field-hint">L'ancien mot de passe n'est pas demandé. Transmettez le nouveau mot de passe à l'utilisateur.</p>
              }
            </div>
            <div class="dialog-actions">
              <button type="button" class="btn-quiet" (click)="resetTarget.set(null)">Annuler</button>
              <button type="submit" class="btn-primary" [disabled]="resetForm.invalid || resetting()">
                {{ resetting() ? 'Réinitialisation…' : 'Réinitialiser' }}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    }
  `,
})
export class UsersPage {
  private readonly api = inject(UsersApi);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly confirm = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly roles: RoleOption[] = [
    { value: 'ADMIN', label: 'Administrateur', hint: 'Accès complet : comptes, paramètres, journal d’audit.' },
    { value: 'MANAGER', label: 'Manager', hint: 'Catalogue, stock, ventes et annulations.' },
    { value: 'CASHIER', label: 'Caissier', hint: 'Encaissement et consultation uniquement.' },
  ];

  private readonly pageSize = 10;
  /**
   * Full roster from GET /users. The endpoint returns every account (no
   * server-side search or paging), so the search box and the paginator
   * work on this local list — the same signals drive both.
   */
  private readonly allItems = signal<UserView[]>([]);
  readonly page = signal(0);
  readonly loading = signal(false);
  readonly searchText = signal('');

  readonly filteredItems = computed(() => {
    const q = this.searchText().trim().toLowerCase();
    const list = this.allItems();
    if (!q) return list;
    return list.filter((u) =>
      [u.username, u.displayName, u.email ?? '', roleLabelOf(u.role)]
        .some((value) => value.toLowerCase().includes(q)),
    );
  });

  readonly items = computed(() => {
    const start = this.page() * this.pageSize;
    return this.filteredItems().slice(start, start + this.pageSize);
  });
  readonly totalElements = computed(() => this.filteredItems().length);
  readonly totalPages = computed(() => Math.ceil(this.totalElements() / this.pageSize));

  readonly showCreate = signal(false);
  readonly creating = signal(false);
  readonly showCreatePassword = signal(false);

  readonly editing = signal<UserView | null>(null);
  readonly savingEdit = signal(false);

  readonly resetTarget = signal<UserView | null>(null);
  readonly resetting = signal(false);
  readonly showResetPassword = signal(false);

  readonly activeCount = computed(() => this.filteredItems().filter((u) => u.enabled).length);

  readonly searchForm = this.fb.nonNullable.group({ search: [''] });

  readonly createForm = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(100)]],
    displayName: ['', [Validators.maxLength(120)]],
    email: ['', [Validators.email, Validators.maxLength(255)]],
    role: ['CASHIER' as UserRole, [Validators.required]],
    password: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(72)]],
  });

  readonly editForm = this.fb.nonNullable.group({
    displayName: ['', [Validators.maxLength(120)]],
    email: ['', [Validators.email, Validators.maxLength(255)]],
    role: ['CASHIER' as UserRole, [Validators.required]],
    enabled: [true],
  });

  readonly resetForm = this.fb.nonNullable.group({
    newPassword: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(72)]],
  });

  constructor() {
    this.reload();

    // Action dialogs are native <dialog> elements: open them modally as soon
    // as the template renders them (Esc, focus trap and inert page for free).
    afterRenderEffect(() => {
      this.showCreate();
      this.editing();
      this.resetTarget();
      const root = this.host.nativeElement;
      for (const sel of ['dialog[data-user-create]', 'dialog[data-user-edit]', 'dialog[data-user-reset]']) {
        const dialog = root.querySelector<HTMLDialogElement>(sel);
        if (dialog && !dialog.open) dialog.showModal();
      }
    });

    // Freeze the page behind any open dialog.
    effect((onCleanup) => {
      const open = this.showCreate() || this.editing() !== null || this.resetTarget() !== null;
      if (typeof document === 'undefined') return;
      document.body.classList.toggle('no-scroll', open);
      onCleanup(() => document.body.classList.remove('no-scroll'));
    });

    this.destroyRef.onDestroy(() => {
      if (typeof document !== 'undefined') document.body.classList.remove('no-scroll');
    });
  }

  /** Wire enum → French display label (shared helper, display only). */
  roleLabel(role: string): string {
    return roleLabelOf(role);
  }

  roleHint(role: string): string {
    return this.roles.find((r) => r.value === role)?.hint ?? '';
  }

  /** Show a validation message only once a control was touched or edited. */
  invalid(control: AbstractControl): boolean {
    return control.invalid && (control.dirty || control.touched);
  }

  /** A click on the dialog backdrop (outside the card) closes the dialog. */
  onDialogBackdrop(event: MouseEvent): void {
    const dialog = event.currentTarget as HTMLDialogElement | null;
    if (dialog && event.target === dialog) dialog.close();
  }

  reload(): void {
    this.loading.set(true);
    this.api.list().subscribe({
      next: (res) => {
        // The backend returns a bare array on this endpoint (not a PageResponse);
        // accept both shapes so the table never shows a false "empty" state.
        const raw = res as unknown as UserView[] | { items: UserView[] };
        const list = Array.isArray(raw) ? raw : (raw as { items: UserView[] }).items ?? [];
        this.allItems.set(list);
        const lastPage = Math.max(0, this.totalPages() - 1);
        if (this.page() > lastPage) this.page.set(lastPage);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  onSearchInput(event: Event): void {
    this.searchText.set((event.target as HTMLInputElement).value);
    this.page.set(0);
  }

  clearSearch(): void {
    this.searchForm.reset({ search: '' });
    this.searchText.set('');
    this.page.set(0);
  }

  goToPage(p: number): void {
    this.page.set(p);
  }

  /* ── Create ─────────────────────────────────────────────────────────── */

  openCreate(): void {
    this.editing.set(null);
    this.resetTarget.set(null);
    this.showCreatePassword.set(false);
    this.createForm.reset({ username: '', displayName: '', email: '', role: 'CASHIER', password: '' });
    this.showCreate.set(true);
  }

  create(): void {
    this.createForm.markAllAsTouched();
    if (this.createForm.invalid || this.creating()) return;
    const v = this.createForm.getRawValue();
    this.creating.set(true);
    this.api.create({
      username: v.username.trim(),
      displayName: v.displayName.trim() || null,
      email: v.email.trim() || null,
      role: v.role,
      password: v.password,
    }).subscribe({
      next: () => {
        this.creating.set(false);
        this.toast.success('Utilisateur créé');
        this.showCreate.set(false);
        this.createForm.reset({ username: '', displayName: '', email: '', role: 'CASHIER', password: '' });
        this.reload();
      },
      error: (e) => {
        this.creating.set(false);
        this.toast.error(e?.message ?? 'Échec');
      },
    });
  }

  /* ── Edit ───────────────────────────────────────────────────────────── */

  openEdit(u: UserView): void {
    this.showCreate.set(false);
    this.resetTarget.set(null);
    this.editForm.reset({ displayName: u.displayName ?? '', email: u.email ?? '', role: u.role, enabled: u.enabled });
    this.editing.set(u);
  }

  saveEdit(): void {
    const u = this.editing();
    if (!u || this.savingEdit()) return;
    this.editForm.markAllAsTouched();
    if (this.editForm.invalid) return;
    const v = this.editForm.getRawValue();
    this.savingEdit.set(true);
    this.api.update(u.id, {
      displayName: v.displayName.trim() || null,
      email: v.email.trim() || null,
      role: v.role,
      enabled: v.enabled,
    }).subscribe({
      next: () => {
        this.savingEdit.set(false);
        this.toast.success('Utilisateur mis à jour');
        this.editing.set(null);
        this.reload();
      },
      error: (e) => {
        this.savingEdit.set(false);
        this.toast.error(e?.message ?? 'Échec');
      },
    });
  }

  async toggleEnabled(u: UserView): Promise<void> {
    const name = u.displayName || u.username;
    const ok = await this.confirm.open(
      u.enabled
        ? {
            title: `Désactiver le compte de ${name} ?`,
            message:
              "L'utilisateur ne pourra plus se connecter. Ses ventes et son historique sont conservés, " +
              'et le compte pourra être réactivé à tout moment.',
            confirmLabel: 'Désactiver',
            danger: true,
          }
        : {
            title: `Réactiver le compte de ${name} ?`,
            message: "L'utilisateur pourra de nouveau se connecter à l'application.",
            confirmLabel: 'Réactiver',
          },
    );
    if (!ok) return;
    this.api.update(u.id, { enabled: !u.enabled }).subscribe({
      next: () => {
        this.toast.success(u.enabled ? 'Utilisateur désactivé' : 'Utilisateur activé');
        this.reload();
      },
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }

  /* ── Reset password ─────────────────────────────────────────────────── */

  openReset(u: UserView): void {
    this.showCreate.set(false);
    this.editing.set(null);
    this.showResetPassword.set(false);
    this.resetForm.reset({ newPassword: '' });
    this.resetTarget.set(u);
  }

  savePasswordReset(): void {
    const u = this.resetTarget();
    if (!u || this.resetting()) return;
    this.resetForm.markAllAsTouched();
    if (this.resetForm.invalid) return;
    this.resetting.set(true);
    this.api.resetPassword(u.id, this.resetForm.getRawValue().newPassword).subscribe({
      next: () => {
        this.resetting.set(false);
        this.toast.success('Mot de passe réinitialisé');
        this.resetTarget.set(null);
      },
      error: (e) => {
        this.resetting.set(false);
        this.toast.error(e?.message ?? 'Échec');
      },
    });
  }
}
