import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthStore } from '../../core/services/auth.store';
import { landingPathForRole } from '../../core/guards/auth.guard';

/** Role-aware landing: CASHIER → /pos, STOCK_MANAGER → /inventory, else /dashboard. */
@Component({
  selector: 'app-landing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section class="place-self-center text-ink-subtle">…</section>`,
})
export class LandingPage {
  constructor() {
    const role = inject(AuthStore).currentUser()?.role ?? null;
    void inject(Router).navigate([landingPathForRole(role)], { replaceUrl: true });
  }
}
