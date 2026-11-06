import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatMenuModule } from '@angular/material/menu';
import { AuthStore } from '../../core/services/auth.store';
import { ConfigStore } from '../../core/services/config.store';
import { SessionService } from '../../core/services/session.service';
import { UserRole } from '../../core/models/auth';

interface NavItem {
  path: string;
  label: string;
  roles: UserRole[]; // empty = all authenticated roles
}

const NAV_ITEMS: NavItem[] = [
  { path: '/dashboard', label: 'Tableau de bord', roles: ['ADMIN', 'MANAGER'] },
  { path: '/pos', label: 'Encaissement', roles: [] },
  { path: '/inventory', label: 'Inventaire', roles: [] },
  { path: '/history', label: 'Historique des ventes', roles: [] },
  { path: '/products', label: 'Produits', roles: ['ADMIN', 'MANAGER', 'STOCK_MANAGER'] },
  { path: '/users', label: 'Utilisateurs', roles: ['ADMIN'] },
  { path: '/settings', label: 'Paramètres', roles: ['ADMIN'] },
];

/**
 * App shell: 56px top bar (store name, user menu) + role-filtered sidebar
 * + content outlet. Nav visibility follows the route permission map;
 * the backend re-checks every call.
 */
@Component({
  selector: 'app-main-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatMenuModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: grid; grid-template-rows: 56px 1fr; min-height: 100vh; }
    nav a {
      display: flex; align-items: center; gap: 10px;
      padding: 6px 14px; margin: 2px 12px; border-radius: var(--radius-md);
      color: var(--color-ink-subtle); text-decoration: none; font-size: 13px; font-weight: 500;
    }
    nav a:hover { background: var(--color-surface-1); color: var(--color-ink); }
    nav a.active { background: var(--color-surface-2); color: var(--color-ink); }
  `,
  template: `
    <header class="flex h-14 items-center justify-between border-b border-hairline bg-canvas px-4">
      <button
        type="button"
        class="flex items-center gap-3 bg-transparent text-left"
        (click)="goHome()">
        <span class="text-[15px] font-semibold tracking-[-0.01em] text-ink">
          {{ config.current()?.storeName || 'Gestion des vêtements' }}
        </span>
      </button>
      <div data-testid="user-menu">
        <button
          class="flex h-9 items-center gap-2 rounded-md border border-hairline bg-surface-1 px-3 text-[13px] font-medium text-ink hover:border-hairline-strong"
          [matMenuTriggerFor]="userMenu">
          {{ auth.currentUser()?.displayName || auth.currentUser()?.username }}
          <span class="status-badge">{{ roleLabel }}</span>
        </button>
        <mat-menu #userMenu="matMenu" xPosition="before">
          <button mat-menu-item routerLink="/profile">Mon compte</button>
          <button mat-menu-item (click)="logout()">Se déconnecter</button>
        </mat-menu>
      </div>
    </header>
    <div class="grid min-h-0 grid-cols-[220px_1fr]">
      <nav aria-label="Navigation principale" class="border-r border-hairline bg-canvas py-3" data-testid="sidenav">
        @for (item of visibleItems(); track item.path) {
          <a [routerLink]="item.path" routerLinkActive="active" class="text-sm">{{ item.label }}</a>
        }
      </nav>
      <main class="min-w-0 overflow-x-auto p-6">
        <router-outlet />
      </main>
    </div>
  `,
})
export class MainLayout {
  readonly auth = inject(AuthStore);
  readonly config = inject(ConfigStore);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);

  readonly visibleItems = computed(() => {
    const role = this.auth.currentUser()?.role;
    return NAV_ITEMS.filter((item) => item.roles.length === 0 || item.roles.includes(role as UserRole));
  });

  get roleLabel(): string {
    const role = this.auth.currentUser()?.role ?? '';
    return (
      ({ ADMIN: 'Admin', MANAGER: 'Gestion', CASHIER: 'Caisse', STOCK_MANAGER: 'Stock' } as Record<string, string>)[role] ?? role
    );
  }

  /** Clicking the store name returns to the role landing. */
  goHome(): void {
    void this.router.navigate(['/']);
  }

  async logout(): Promise<void> {
    await this.session.logout();
    await this.router.navigate(['/login']);
  }
}
