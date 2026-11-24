import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { AuthApi } from '../../core/services/auth.api';
import { AuthStore } from '../../core/services/auth.store';
import { ToastService } from '../../core/services/toast.service';
import { UserView } from '../../core/models/settings';
import { StoreDatePipe } from '../../shared/pipes/store-date.pipe';
import { roleLabel as roleLabelOf } from '../../shared/labels';

@Component({
  selector: 'app-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, StoreDatePipe],
  template: `
    <h1 class="type-display m-0 text-[28px] text-ink">Mon compte</h1>

    <div class="mt-4 grid gap-4 lg:grid-cols-2">
      <section class="card p-4">
        <h2 class="m-0 text-base text-ink">Profil</h2>
        @if (profile(); as p) {
          <dl class="mt-3 grid gap-2 text-sm">
            <div class="flex justify-between border-b border-hairline pb-2"><dt class="text-ink-muted">Utilisateur</dt><dd class="m-0">{{ p.username }}</dd></div>
            <div class="flex justify-between border-b border-hairline pb-2"><dt class="text-ink-muted">Nom affiché</dt><dd class="m-0">{{ p.displayName || '—' }}</dd></div>
            <div class="flex justify-between border-b border-hairline pb-2"><dt class="text-ink-muted">Email</dt><dd class="m-0">{{ p.email || '—' }}</dd></div>
            <div class="flex justify-between border-b border-hairline pb-2"><dt class="text-ink-muted">Rôle</dt><dd class="m-0"><span class="status-badge">{{ roleLabel(p.role) }}</span></dd></div>
            <div class="flex justify-between border-b border-hairline pb-2"><dt class="text-ink-muted">Actif</dt><dd class="m-0">{{ p.enabled ? 'Oui' : 'Non' }}</dd></div>
            <div class="flex justify-between"><dt class="text-ink-muted">Créé</dt><dd class="m-0">{{ p.createdAt | appDate:'date' }}</dd></div>
          </dl>
        } @else {
          <p class="text-sm text-ink-subtle">Chargement…</p>
        }
      </section>

      <section class="card p-4">
        <h2 class="m-0 text-base text-ink">Changer mon mot de passe</h2>
        <form [formGroup]="form" (ngSubmit)="change()" class="mt-3 grid gap-3">
          <label class="grid gap-1 text-[13px] text-ink-muted">Mot de passe actuel *
            <input formControlName="currentPassword" type="password" class="login-input" autocomplete="current-password" />
          </label>
          <label class="grid gap-1 text-[13px] text-ink-muted">Nouveau mot de passe (10–72) *
            <input formControlName="newPassword" type="password" class="login-input" autocomplete="new-password" />
          </label>
          @if (form.controls.newPassword.touched && form.controls.newPassword.invalid) {
            <p class="m-0 text-[12px] text-danger">Le nouveau mot de passe doit contenir entre 10 et 72 caractères.</p>
          }
          <span>
            <button type="submit" mat-flat-button class="login-cta" [disabled]="form.invalid || saving()">
              {{ saving() ? 'En cours…' : 'Changer le mot de passe' }}
            </button>
          </span>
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

  readonly form = this.fb.nonNullable.group({
    currentPassword: ['', [Validators.required]],
    newPassword: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(72)]],
  });

  constructor() {
    this.refresh();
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
      },
      error: (e) => {
        this.saving.set(false);
        this.toast.error(e?.message ?? 'Échec');
      },
    });
  }
}
