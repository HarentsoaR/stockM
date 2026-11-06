import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthApi } from './auth.api';
import { AuthStore } from './auth.store';
import { ConfigStore } from './config.store';
import { CurrentUser, LoginRequest } from '../models/auth';

/**
 * Session orchestration on top of the stores and APIs:
 * - restore(): app-startup flow (warm CSRF cookie, then GET /auth/me)
 * - login(): CSRF cookie already warm; POST /auth/login + load config
 * - logout(): POST /auth/logout + clear local state
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly api = inject(AuthApi);
  private readonly authStore = inject(AuthStore);
  private readonly configStore = inject(ConfigStore);

  private restored = false;

  currentUser(): CurrentUser | null {
    return this.authStore.currentUser();
  }

  /** Called by the app initializer once before boot. */
  async restore(): Promise<void> {
    try {
      await firstValueFrom(this.api.csrf());
      const user = await firstValueFrom(this.api.me());
      this.authStore.setCurrentUser(user);
      await this.configStore.load();
    } catch {
      // Not signed in (or server down) — keep the anonymous shell booting.
      this.authStore.setCurrentUser(null);
      this.configStore.clear();
    } finally {
      this.restored = true;
    }
  }

  /** POST /auth/login. CSRF cookie must already exist (initializer). */
  async login(credentials: LoginRequest): Promise<CurrentUser> {
    const user = await firstValueFrom(this.api.login(credentials));
    this.authStore.setCurrentUser(user);
    await this.configStore.load();
    return user;
  }

  async logout(): Promise<void> {
    try {
      if (this.restored) {
        await firstValueFrom(this.api.logout());
      }
    } finally {
      this.authStore.setCurrentUser(null);
      this.configStore.clear();
    }
  }
}
