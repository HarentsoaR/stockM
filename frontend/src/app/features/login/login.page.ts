import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { parseApiError } from '../../core/services/api-error';
import { getErrorMessage } from '../../core/services/error-messages';
import { SessionService } from '../../core/services/session.service';
import { ConfigStore } from '../../core/services/config.store';
import { environment } from '../../../environments/environment';

/**
 * Login screen. The session cookie comes from the backend; on success we
 * navigate to the role landing or the returnUrl the authGuard preserved.
 */
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .login-card {
      width: min(400px, calc(100vw - 48px));
      padding: var(--space-xl);
    }
    /* Component-scoped override: Green Accent focus + 4px base radius. */
    .login-input:focus {
      outline: none;
      border-color: var(--color-primary);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 12%, transparent);
    }
    .login-cta {
      background: var(--color-primary) !important;
      color: var(--color-on-primary) !important;
      border-radius: var(--radius-pill) !important;
      min-height: 44px;
      font-weight: 600;
      letter-spacing: var(--tracking-brand);
      transition: all 0.2s ease;
    }
    .login-cta:hover:not([disabled]) { background: var(--color-primary-hover) !important; }
    .login-cta:active:not([disabled]) { transform: scale(0.95); }
    .login-cta[disabled] { opacity: 0.5; }
  `,
  template: `
    <main class="grid min-h-screen place-items-center">
      <div class="grid gap-6">
        <span aria-hidden="true" class="mx-auto grid h-14 w-14 place-items-center rounded-full bg-primary text-white" style="box-shadow: var(--shadow-float);">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
            <path d="M3 6h18" /><path d="M16 10a4 4 0 0 1-8 0" />
          </svg>
        </span>
        <section class="login-card card" aria-labelledby="login-title">
          <h1 id="login-title" class="type-display m-0 text-[24px]">Connexion</h1>
          <p class="mt-1 mb-0 text-[14px] text-ink-subtle tracking-[-0.01em]">
            {{ config.current()?.storeName || 'Gestion des vêtements' }}
          </p>

        <form class="mt-6 flex flex-col gap-4" [formGroup]="form" (ngSubmit)="submit()">
          <label class="grid gap-1.5 text-[13px] font-medium text-ink-muted" for="username">
            Identifiant
            <input
              id="username"
              type="text"
              formControlName="username"
              class="login-input"
              autocomplete="username"
              required />
          </label>
          <label class="grid gap-1.5 text-[13px] font-medium text-ink-muted" for="password">
            Mot de passe
            <input
              id="password"
              type="password"
              formControlName="password"
              class="login-input"
              autocomplete="current-password"
              required />
          </label>

          @if (error(); as errorMessage) {
            <p
              class="m-0 text-[13px]"
              style="color: var(--color-danger);"
              role="alert"
              data-testid="login-error">
              {{ errorMessage }}
            </p>
          }

          <button type="submit" mat-flat-button class="login-cta" [disabled]="loading()">
            {{ loading() ? 'Connexion…' : 'Se connecter' }}
          </button>
        </form>

        <p class="mt-6 mb-0 text-center text-[12px]" style="color: var(--color-ink-tertiary);">
          Application locale — v{{ version }}
        </p>
        </section>
      </div>
    </main>
  `,
})
export class LoginPage {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly session = inject(SessionService);
  readonly config = inject(ConfigStore);

  readonly form = this.fb.nonNullable.group({
    username: ['', [Validators.required]],
    password: ['', [Validators.required]],
  });

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly version = environment.appVersion;

  async submit(): Promise<void> {
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      const user = await this.session.login(this.form.getRawValue());
      const rawReturnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      const returnUrl = rawReturnUrl?.startsWith('/') ? rawReturnUrl : null;
      const fallback = user.role === 'CASHIER' ? '/pos' : user.role === 'STOCK_MANAGER' ? '/inventory' : '/dashboard';
      await this.router.navigate([returnUrl ?? fallback]);
    } catch (err) {
      // AUTH_FAILED is surfaced here (login is silent to the interceptor to
      // keep this inline error instead of a toast + redirect loop).
      this.error.set(
        err && typeof err === 'object' && 'errorCode' in err
          ? getErrorMessage(err as ReturnType<typeof parseApiError>)
          : "Une erreur est survenue. Réessayez.",
      );
    } finally {
      this.loading.set(false);
    }
  }
}
