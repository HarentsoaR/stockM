import { inject } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  CanActivateChildFn,
  CanActivateFn,
  Router,
} from '@angular/router';
import { AuthStore } from '../services/auth.store';
import { ToastService } from '../services/toast.service';

export const UNAUTHORIZED_MESSAGE = "Vous n'avez pas la permission d'accéder à cette page.";

/** Blocks anonymous access; redirects to /login keeping the deep link. */
export const authGuard: CanActivateFn = (_route, state) => {
  const authStore = inject(AuthStore);
  const router = inject(Router);
  if (authStore.authenticated()) {
    return true;
  }
  return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

/** Same check applied to child routes of the main layout. */
export const authChildGuard: CanActivateChildFn = (_route, state) => authGuard(_route, state);

/**
 * Route-level role gate: `data: { roles: [...] }`. An absent or empty roles
 * array means "any authenticated user". Wrong role → single neutral toast and
 * redirect to the role landing (the backend remains the real enforcer).
 */
export const roleGuard: CanActivateFn = (route) => {
  const authStore = inject(AuthStore);
  const router = inject(Router);
  const toast = inject(ToastService);
  const roles: readonly string[] = route.data['roles'] ?? [];

  // Anonymous users are the authGuard's job — a role redirect here would
  // send them to the landing page and back into the auth loop forever.
  if (!authStore.authenticated()) {
    return true;
  }
  if (authStore.hasAnyRole(...(roles as never[]))) {
    return true;
  }
  toast.error(UNAUTHORIZED_MESSAGE);
  return router.createUrlTree([landingPathForRole(authStore.currentUser()?.role ?? null)]);
};

/** Role-aware landing page: cashiers land on the POS, stock managers on inventory. */
export function landingPathForRole(role: string | null): string {
  switch (role) {
    case 'CASHIER':
      return '/pos';
    case 'STOCK_MANAGER':
      return '/inventory';
    default:
      return '/dashboard';
  }
}
