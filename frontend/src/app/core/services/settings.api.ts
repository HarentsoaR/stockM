import { Injectable } from '@angular/core';
import { PageResponse } from '../models/api';
import { AuditLogView } from '../models/settings';
import {
  ConfigView,
  PasswordChangeRequest,
  SettingsUpdateRequest,
  SettingsView,
  UserCreateRequest,
  UserUpdateRequest,
  UserView,
} from '../models/settings';
import { BaseApi } from './base.api';

/** Mirrors SettingsController (/api/v1/settings, /api/v1/config). */
@Injectable({ providedIn: 'root' })
export class SettingsApi extends BaseApi {
  /** Non-sensitive config for any authenticated user. */
  getConfig() {
    return this.http.get<ConfigView>(`${this.baseUrl}/config`);
  }

  getSettings() {
    return this.http.get<SettingsView>(`${this.baseUrl}/settings`);
  }

  updateSettings(body: SettingsUpdateRequest) {
    return this.http.put<SettingsView>(`${this.baseUrl}/settings`, body);
  }
}

/** Mirrors UserAdminController (/api/v1/users) — ADMIN only, except /me. */
@Injectable({ providedIn: 'root' })
export class UsersApi extends BaseApi {
  list(params?: { search?: string }, page?: { page?: number; size?: number; sort?: string }) {
    return this.http.get<PageResponse<UserView>>(`${this.baseUrl}/users`, {
      params: this.params(params, page),
    });
  }

  get(userId: string) {
    return this.http.get<UserView>(`${this.baseUrl}/users/${userId}`);
  }

  create(body: UserCreateRequest) {
    return this.http.post<UserView>(`${this.baseUrl}/users`, body);
  }

  update(userId: string, body: UserUpdateRequest) {
    return this.http.put<UserView>(`${this.baseUrl}/users/${userId}`, body);
  }

  resetPassword(userId: string, newPassword: string) {
    return this.http.patch<void>(`${this.baseUrl}/users/${userId}/password`, { newPassword });
  }
}

/** Mirrors AuditLogController (/api/v1/audit-log) — ADMIN only. */
@Injectable({ providedIn: 'root' })
export class AuditLogApi extends BaseApi {
  list(params?: { search?: string }, page?: { page?: number; size?: number }) {
    return this.http.get<PageResponse<AuditLogView>>(`${this.baseUrl}/audit-log`, {
      params: this.params(params, page),
    });
  }
}
