import { Injectable } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { CurrentUser, LoginRequest, PasswordChangeRequest, UserRole } from '../models/auth';
import { UserView } from '../models/settings';
import { BaseApi } from './base.api';
import { SILENT_ERROR } from '../interceptors/api-error.interceptor';

/**
 * Mirrors AuthController (/api/v1/auth) and the current-user part of
 * UserAdminController (/api/v1/users/me).
 *
 * CSRF flow handled by Angular HttpClient defaults once the app
 * initializer has warmed the XSRF-TOKEN cookie via GET /auth/csrf.
 */
@Injectable({ providedIn: 'root' })
export class AuthApi extends BaseApi {
  /** Warms the XSRF-TOKEN cookie (must run before the first POST). */
  csrf() {
    return this.http.get<{ header: string; parameterName: string; token: string }>(
      `${this.baseUrl}/auth/csrf`,
    );
  }

  login(body: LoginRequest) {
    // SILENT_ERROR: the login screen renders AUTH_FAILED inline; the global
    // interceptor must not toast it or redirect on 401.
    return this.http.post<CurrentUser>(`${this.baseUrl}/auth/login`, body, {
      context: new HttpContext().set(SILENT_ERROR, true),
    });
  }

  logout() {
    return this.http.post<void>(`${this.baseUrl}/auth/logout`, {});
  }

  me() {
    return this.http.get<CurrentUser>(`${this.baseUrl}/auth/me`);
  }

  myProfile() {
    return this.http.get<UserView>(`${this.baseUrl}/users/me`);
  }

  changeMyPassword(body: PasswordChangeRequest) {
    return this.http.put<void>(`${this.baseUrl}/users/me/password`, body);
  }
}

export type { CurrentUser, UserRole };
