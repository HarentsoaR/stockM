import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthApi } from '../../core/services/auth.api';
import { ToastService } from '../../core/services/toast.service';
import { UserView } from '../../core/models/settings';
import { StoreDatePipe } from '../../shared/pipes/store-date.pipe';
import { roleLabel as roleLabelOf } from '../../shared/labels';

/**
 * « Mon compte » — identity summary on the left (navy brand cover, initials
 * avatar, role/status badges, account metadata) and a security card on the
 * right with reveal toggles on both password fields.
 */
@Component({
  selector: 'app-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, StoreDatePipe],
  styles: `
    .profile-cover {
      position: relative;
      height: 76px;
      background:
        radial-gradient(circle at 88% 32%, var(--color-cta) 0 6px, transparent 7px),
        radial-gradient(circle at 77% 74%, var(--color-cta) 0 4px, transparent 5px),
        radial-gradient(circle at 66% 16%, transparent 0 20px, var(--color-cta) 21px 22.5px, transparent 23.5px),
        linear-gradient(135deg, var(--color-house) 0%, var(--color-house-soft) 100%);
    }
    .profile-avatar {
      position: relative;
      z-index: 1;
      display: grid;
      place-items: center;
      width: 66px;
      height: 66px;
      margin-top: -35px;
      border: 3px solid var(--color-surface-1);
      border-radius: 50%;
      background: var(--color-cta);
      color: var(--color-on-cta);
      font-family: var(--font-display);
      font-size: 22px;
      font-weight: 700;
      letter-spacing: 0.02em;
      text-transform: uppercase;
      box-shadow: var(--shadow-card);
      box-sizing: border-box;
    }
    .profile-handle {
      font-size: 13px;
      color: var(--color-ink-tertiary);
      overflow-wrap: anywhere;
    }
    .profile-role {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      margin-top: 10px;
      padding: 3px 10px;
      border-radius: var(--radius-pill);
      background: var(--color-primary-soft);
      color: var(--color-primary);
      font-size: 12px;
      font-weight: 700;
      line-height: 1.4;
    }
    .profile-meta {
      display: grid;
      gap: 0;
      margin: 16px 0 0;
      border-top: 1px solid var(--color-hairline);
    }
    .profile-meta > div {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 14px;
      padding: 10px 0;
      border-bottom: 1px solid var(--color-hairline);
    }
    .profile-meta > div:last-child {
      border-bottom: 0;
      padding-bottom: 0;
    }
    .profile-meta dt {
      flex: none;
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--color-ink-tertiary);
    }
    .profile-meta dd {
      margin: 0;
      min-width: 0;
      font-size: 13.5px;
      text-align: right;
      color: var(--color-ink);
      overflow-wrap: anywhere;
    }
    .profile-meta dd.is-muted {
      color: var(--color-ink-tertiary);
    }

    /* Security card */
    .sec-head {
      display: flex;
      align-items: flex-start;
      gap: 12px;
    }
    .sec-icon {
      display: inline-grid;
      place-items: center;
      flex: none;
      width: 38px;
      height: 38px;
      border-radius: 10px;
      background: var(--color-primary-soft);
      color: var(--color-primary);
    }
    .profile-form {
      display: grid;
      gap: 16px;
      margin-top: 18px;
    }
    .profile-form-actions {
      display: flex;
      justify-content: flex-end;
      padding-top: 2px;
    }
    .profile-form-actions .btn-primary {
      min-width: 0;
      width: 100%;
    }
    @media (min-width: 480px) {
      .profile-form-actions .btn-primary {
        width: auto;
        padding-left: 22px;
        padding-right: 22px;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .icon-action {
        transition: none;
      }
    }
  `,
  template: `
    <h1 class="type-display m-0 text-[28px] text-ink">Mon compte</h1>
    <p class="mt-1 mb-0 text-sm text-ink-subtle">Vos informations et la sécurité de votre accès.</p>

    <div class="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
      <!-- Identity -->
      <section class="card overflow-hidden" aria-labelledby="profile-id-title">
        <div class="profile-cover" aria-hidden="true"></div>
        <div class="px-4 pb-4 sm:px-5 sm:pb-5">
          @if (profile(); as p) {
            <div class="profile-avatar" aria-hidden="true">{{ initials() }}</div>
            <div class="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5">
              <h2 id="profile-id-title" class="m-0 text-[18px] leading-tight text-ink">
                {{ p.displayName || p.username }}
              </h2>
              <span class="status-badge"
                    [class.status-badge--success]="p.enabled"
                    [class.status-badge--danger]="!p.enabled">
                {{ p.enabled ? 'Actif' : 'Désactivé' }}
              </span>
            </div>
            <p class="profile-handle m-0 mt-1">&#64;{{ p.username }}</p>
            <span class="profile-role">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
              </svg>
              {{ roleLabel(p.role) }}
            </span>

            <dl class="profile-meta">
              <div>
                <dt>Email</dt>
                @if (p.email) {
                  <dd>{{ p.email }}</dd>
                } @else {
                  <dd class="is-muted">Non renseigné</dd>
                }
              </div>
              <div>
                <dt>Compte créé</dt>
                <dd>{{ p.createdAt | appDate:'date' }}</dd>
              </div>
              <div>
                <dt>Dernière mise à jour</dt>
                <dd>{{ p.updatedAt | appDate:'date' }}</dd>
              </div>
            </dl>
          } @else {
            <p class="m-0 mt-4 text-sm text-ink-subtle" aria-live="polite">Chargement du profil…</p>
          }
        </div>
      </section>

      <!-- Security -->
      <section class="card p-4 sm:p-5" aria-labelledby="profile-security-title">
        <div class="sec-head">
          <span class="sec-icon" aria-hidden="true">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          </span>
          <div>
            <h2 id="profile-security-title" class="m-0 text-base text-ink">Mot de passe</h2>
            <p class="m-0 mt-0.5 text-[13px] leading-snug text-ink-tertiary">
              Modifiez votre mot de passe. Vous restez connecté après l’enregistrement.
            </p>
          </div>
        </div>

        <form [formGroup]="form" (ngSubmit)="change()" class="profile-form" novalidate>
          <div class="field">
            <label class="field-label" for="profile-current">Mot de passe actuel *</label>
            <span class="input-affix">
              <input id="profile-current" formControlName="currentPassword"
                     [type]="showCurrent() ? 'text' : 'password'" class="login-input"
                     autocomplete="current-password" placeholder="Votre mot de passe actuel" />
              <button type="button" class="icon-action" (click)="showCurrent.set(!showCurrent())"
                      [attr.data-tip]="showCurrent() ? 'Masquer' : 'Afficher'"
                      [attr.aria-label]="showCurrent() ? 'Masquer le mot de passe actuel' : 'Afficher le mot de passe actuel'">
                @if (showCurrent()) {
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
            @if (invalid('currentPassword')) {
              <p class="field-error">Saisissez votre mot de passe actuel.</p>
            }
          </div>

          <div class="field">
            <label class="field-label" for="profile-new">Nouveau mot de passe *</label>
            <span class="input-affix">
              <input id="profile-new" formControlName="newPassword"
                     [type]="showNew() ? 'text' : 'password'" class="login-input"
                     autocomplete="new-password" placeholder="10 caractères minimum" />
              <button type="button" class="icon-action" (click)="showNew.set(!showNew())"
                      [attr.data-tip]="showNew() ? 'Masquer' : 'Afficher'"
                      [attr.aria-label]="showNew() ? 'Masquer le nouveau mot de passe' : 'Afficher le nouveau mot de passe'">
                @if (showNew()) {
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
            @if (invalid('newPassword')) {
              <p class="field-error">Le nouveau mot de passe doit contenir entre 10 et 72 caractères.</p>
            } @else {
              <p class="field-hint">10 à 72 caractères. Une phrase longue est plus sûre qu’un mot court.</p>
            }
          </div>

          <div class="profile-form-actions">
            <button type="submit" class="btn-primary" [disabled]="form.invalid || saving()">
              {{ saving() ? 'Enregistrement…' : 'Changer le mot de passe' }}
            </button>
          </div>
        </form>
      </section>
    </div>
  `,
})
export class ProfilePage {
  /** Wire enum → French display label (display only). */
  roleLabel(role: string): string {
    return roleLabelOf(role);
  }
  private readonly authApi = inject(AuthApi);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  readonly profile = signal<UserView | null>(null);
  readonly saving = signal(false);
  readonly showCurrent = signal(false);
  readonly showNew = signal(false);

  /** Two-letter avatar monogram from the display name (or the username). */
  readonly initials = computed(() => {
    const p = this.profile();
    if (!p) return '';
    const words = (p.displayName || p.username || '').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return '?';
    const first = words[0]?.[0] ?? '';
    const second = words.length > 1 ? (words[1]?.[0] ?? '') : (words[0]?.[1] ?? '');
    return (first + second).toUpperCase();
  });

  readonly form = this.fb.nonNullable.group({
    currentPassword: ['', [Validators.required]],
    newPassword: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(72)]],
  });

  constructor() {
    this.refresh();
  }

  /** Show a validation message only once a control was touched or edited. */
  invalid(name: 'currentPassword' | 'newPassword'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.dirty || c.touched);
  }

  refresh(): void {
    this.authApi.myProfile().subscribe({
      next: (v) => this.profile.set(v),
      error: (e) => this.toast.error(e?.message ?? 'Échec'),
    });
  }

  async change(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    const result = this.authApi.changeMyPassword({
      currentPassword: v.currentPassword,
      newPassword: v.newPassword,
    });
    result.subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.success('Mot de passe mis à jour');
        this.form.reset({ currentPassword: '', newPassword: '' });
        this.showCurrent.set(false);
        this.showNew.set(false);
      },
      error: (e) => {
        this.saving.set(false);
        this.toast.error(e?.message ?? 'Échec');
      },
    });
  }
}
