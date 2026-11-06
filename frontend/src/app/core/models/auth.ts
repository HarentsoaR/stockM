/** Mirrors com.store.management.users.UserRole. */
export type UserRole = 'ADMIN' | 'MANAGER' | 'CASHIER' | 'STOCK_MANAGER';

/** GET /api/v1/auth/{login? no, /me} response. */
export interface CurrentUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
}

/** GET /api/v1/users/me — richer profile view. */
export interface UserView {
  id: string;
  username: string;
  displayName: string;
  email: string;
  role: UserRole;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface PasswordChangeRequest {
  currentPassword: string;
  newPassword: string;
}
