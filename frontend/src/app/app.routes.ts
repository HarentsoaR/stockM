import { Routes } from '@angular/router';
import { authChildGuard, roleGuard } from './core/guards/auth.guard';

/**
 * Route + permission map — mirrored from frontend-planning.md §1.
 * Features load lazily; the layout guards children (auth), each route
 * declares role data for the roleGuard. Role-aware landing ('') is a
 * tiny redirect component (see features/landing).
 */
export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () =>
      import('./features/login/login.page').then((m) => m.LoginPage),
  },
  {
    path: '',
    loadComponent: () =>
      import('./layouts/main-layout/main-layout').then((m) => m.MainLayout),
    canActivateChild: [authChildGuard, roleGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./features/landing/landing.page').then((m) => m.LandingPage),
      },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage),
        data: { roles: ['ADMIN', 'MANAGER'] },
      },
      {
        path: 'pos',
        loadComponent: () => import('./features/pos/pos.page').then((m) => m.PosPage),
      },
      {
        path: 'history',
        loadComponent: () => import('./features/history/history.page').then((m) => m.HistoryPage),
        data: { roles: ['ADMIN', 'MANAGER', 'CASHIER', 'STOCK_MANAGER'] },
      },
      {
        path: 'history/:saleId',
        loadComponent: () =>
          import('./features/history/sale-detail.page').then((m) => m.SaleDetailPage),
        data: { roles: ['ADMIN', 'MANAGER', 'CASHIER', 'STOCK_MANAGER'] },
      },
      {
        path: 'inventory',
        loadComponent: () =>
          import('./features/inventory/inventory.page').then((m) => m.InventoryPage),
        data: { roles: ['ADMIN', 'MANAGER', 'STOCK_MANAGER'] },
      },
      {
        path: 'inventory/movements',
        loadComponent: () =>
          import('./features/inventory/movements.page').then((m) => m.MovementsPage),
        data: { roles: ['ADMIN', 'MANAGER', 'STOCK_MANAGER'] },
      },
      {
        path: 'inventory/low-stock',
        loadComponent: () =>
          import('./features/inventory/low-stock.page').then((m) => m.LowStockPage),
        data: { roles: ['ADMIN', 'MANAGER', 'STOCK_MANAGER'] },
      },
      {
        path: 'products',
        loadComponent: () =>
          import('./features/products/product-list.page').then((m) => m.ProductListPage),
        data: { roles: ['ADMIN', 'MANAGER', 'STOCK_MANAGER'] },
      },
      {
        path: 'products/:id',
        loadComponent: () =>
          import('./features/products/product-detail.page').then((m) => m.ProductDetailPage),
        data: { roles: ['ADMIN', 'MANAGER', 'STOCK_MANAGER'] },
      },
      {
        path: 'catalog-data',
        loadComponent: () =>
          import('./features/products/catalog-data.page').then((m) => m.CatalogDataPage),
        data: { roles: ['ADMIN', 'MANAGER', 'STOCK_MANAGER'] },
      },
      {
        path: 'users',
        loadComponent: () => import('./features/users/users.page').then((m) => m.UsersPage),
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'settings',
        loadComponent: () => import('./features/settings/settings.page').then((m) => m.SettingsPage),
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'audit-log',
        loadComponent: () => import('./features/audit/audit.page').then((m) => m.AuditPage),
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'profile',
        loadComponent: () => import('./features/profile/profile.page').then((m) => m.ProfilePage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
