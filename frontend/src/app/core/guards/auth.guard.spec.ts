import { TestBed } from '@angular/core/testing';
import { Router, Routes, provideRouter } from '@angular/router';
import { Component } from '@angular/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { authChildGuard, landingPathForRole, roleGuard } from './auth.guard';
import { AuthStore } from '../services/auth.store';
import { ToastService } from '../services/toast.service';

@Component({ template: '', standalone: true })
class StubPage {}

/** Mirrors the real app shape: children live under a guarded parent layout. */
const guardedRoutes: Routes = [
  {
    path: '',
    canActivateChild: [authChildGuard, roleGuard],
    children: [
      { path: '', component: StubPage },
      { path: 'dashboard', component: StubPage, data: { roles: ['ADMIN', 'MANAGER'] } },
      { path: 'users', component: StubPage, data: { roles: ['ADMIN'] } },
      { path: 'inventory', component: StubPage },
      { path: 'pos', component: StubPage },
    ],
  },
  { path: 'login', component: StubPage },
];

describe('auth + role guards (navigation level)', () => {
  let router: Router;
  let authStore: AuthStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AuthStore, ToastService, provideRouter(guardedRoutes)],
    });
    router = TestBed.inject(Router);
    authStore = TestBed.inject(AuthStore);
  });

  it('anonymous users land on /login keeping the deep link', async () => {
    await router.navigate(['/users']);
    expect(router.url).toContain('/login?returnUrl=%2Fusers');
  });

  it('role-less routes accept any authenticated role', async () => {
    authStore.setCurrentUser({ id: 'u', username: 'c', displayName: 'C', role: 'CASHIER' });
    await router.navigate(['/inventory']);
    expect(router.url).toBe('/inventory');
  });

  it('ADMIN: /users ok, /dashboard ok, /users denied for CASHIER redirected to /pos', async () => {
    authStore.setCurrentUser({ id: 'u', username: 'a', displayName: 'A', role: 'ADMIN' });
    await router.navigate(['/users']);
    expect(router.url).toBe('/users');
    await router.navigate(['/dashboard']);
    expect(router.url).toBe('/dashboard');
  });

  it('CASHIER: /pos ok, /users and /dashboard denied (redirect to CASHIER landing)', async () => {
    authStore.setCurrentUser({ id: 'u', username: 'c', displayName: 'C', role: 'CASHIER' });
    await router.navigate(['/pos']);
    expect(router.url).toBe('/pos');
    await router.navigate(['/dashboard']);
    expect(router.url).toBe('/pos');
    await router.navigate(['/users']);
    expect(router.url).toBe('/pos');
  });

  it('STOCK_MANAGER: /inventory ok, /dashboard denied (redirect to inventory)', async () => {
    authStore.setCurrentUser({ id: 'u', username: 's', displayName: 'S', role: 'STOCK_MANAGER' });
    await router.navigate(['/inventory']);
    expect(router.url).toBe('/inventory');
    await router.navigate(['/dashboard']);
    expect(router.url).toBe('/inventory');
  });

  it('landing path per role', () => {
    expect(landingPathForRole('CASHIER')).toBe('/pos');
    expect(landingPathForRole('STOCK_MANAGER')).toBe('/inventory');
    expect(landingPathForRole('ADMIN')).toBe('/dashboard');
    expect(landingPathForRole('MANAGER')).toBe('/dashboard');
    expect(landingPathForRole(null)).toBe('/dashboard');
  });
});
