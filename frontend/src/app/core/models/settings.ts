/** Store settings, public config and audit log — mirrors
 *  com.store.management.settings and com.store.management.audit. */

import { CurrentUser, LoginRequest, PasswordChangeRequest, UserView } from './auth';
import type { UserRole } from './auth';

// Re-exports keep a single import site per feature while models stay grouped.
export type { CurrentUser, LoginRequest, PasswordChangeRequest, UserView, UserRole };

/** GET/PUT /api/v1/settings (ADMIN). */
export interface SettingsView {
  storeName: string;
  address: string;
  phone: string;
  email: string;
  currency: string;
  timeZone: string;
  receiptFooter: string;
  lowStockThreshold: number;
  maxDiscountPercent: number;
  createdAt: string;
  updatedAt: string;
}

export interface SettingsUpdateRequest {
  storeName: string;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  /** ISO 3-letter uppercase. */
  currency: string;
  /** `STORE_TIMEZONE` sentinel allowed. */
  timeZone?: string | null;
  receiptFooter?: string | null;
  lowStockThreshold?: number | null;
  maxDiscountPercent?: number | null;
}

/** GET /api/v1/config — non-sensitive settings for any authenticated user. */
export interface ConfigView {
  storeName: string;
  address: string;
  phone: string;
  email: string;
  currency: string;
  receiptFooter: string;
  timeZone: string;
  /** Badge thresholds for stock views — safe to expose (no secret). */
  lowStockThreshold: number;
  createdAt: string;
  updatedAt: string;
}

/** GET /api/v1/users (ADMIN). */
export interface UserListParams {
  search?: string;
}

export interface UserCreateRequest {
  username: string;
  displayName?: string | null;
  email?: string | null;
  role: UserRole;
  /** 10–72 chars. */
  password: string;
}

/** Partial update. */
export interface UserUpdateRequest {
  displayName?: string | null;
  email?: string | null;
  role?: UserRole | null;
  enabled?: boolean | null;
}

/** GET /api/v1/audit-log row (ADMIN). */
export interface AuditLogView {
  id: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}
