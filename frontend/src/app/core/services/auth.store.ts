import { Injectable, computed, inject, signal } from '@angular/core';
import { CurrentUser, UserRole } from '../models/auth';

/**
 * Signal-based session store. The server keeps the session (JSESSIONID
 * cookie) — this store only mirrors "who is the current user" for guards,
 * navigation filtering and role-based UI switches.
 */
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly current = signal<CurrentUser | null>(null);

  readonly currentUser = this.current.asReadonly();
  readonly authenticated = computed(() => this.current() !== null);

  setCurrentUser(user: CurrentUser | null): void {
    this.current.set(user);
  }

  /** True when the user has any of the given roles (no roles = any auth user). */
  hasAnyRole(...roles: UserRole[]): boolean {
    const user = this.current();
    if (!user) {
      return false;
    }
    return roles.length === 0 || roles.includes(user.role);
  }
}
