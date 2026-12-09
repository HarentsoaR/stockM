import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatMenuModule } from '@angular/material/menu';
import { gsap } from 'gsap';
import { AuthStore } from '../../core/services/auth.store';
import { ConfigStore } from '../../core/services/config.store';
import { SessionService } from '../../core/services/session.service';
import { ThemeService } from '../../core/services/theme.service';
import { UserRole } from '../../core/models/auth';
import { prefersReducedMotion } from '../../shared/motion';
import { roleLabel as roleLabelOf } from '../../shared/labels';

interface NavItem {
  path: string;
  label: string;
  roles: UserRole[]; // empty = all authenticated roles
}

const NAV_ITEMS: NavItem[] = [
  { path: '/dashboard', label: 'Tableau de bord', roles: ['ADMIN', 'MANAGER'] },
  { path: '/pos', label: 'Encaissement', roles: [] },
  { path: '/history', label: 'Historique des ventes', roles: [] },
  { path: '/products', label: 'Produits & stock', roles: ['ADMIN', 'MANAGER'] },
  { path: '/catalog-data', label: 'Données de référence', roles: ['ADMIN', 'MANAGER'] },
  { path: '/users', label: 'Utilisateurs', roles: ['ADMIN'] },
  { path: '/audit-log', label: "Journal d'audit", roles: ['ADMIN'] },
  { path: '/settings', label: 'Paramètres', roles: ['ADMIN'] },
];

/**
 * App shell: 56px top bar (store name, user menu) + role-filtered sidebar
 * + content outlet. Nav visibility follows the route permission map;
 * the backend re-checks every call.
 *
 * Responsive: the sidebar is a grid column at ≥1024px and an off-canvas
 * drawer below, driven by a hamburger in the top bar. GSAP carries only
 * the drawer slide and backdrop fade (continuity of a spatial relationship);
 * everything else stays CSS.
 */
@Component({
  selector: 'app-main-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatMenuModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: grid; grid-template-rows: 56px 1fr; min-height: 100vh; }
    nav a {
      display: flex; align-items: center; gap: 10px;
      padding: 8px 14px; margin: 2px 10px;
      border-radius: var(--radius-pill);
      color: var(--color-ink-muted); text-decoration: none; font-size: 13px; font-weight: 500;
      transition: background 0.2s ease, color 0.2s ease;
    }
    nav a:hover { background: var(--color-surface-1); color: var(--color-ink); }
    nav a:hover:active { transform: scale(0.95); }
    nav a.active {
      background: var(--color-primary-soft); color: var(--color-primary); font-weight: 600;
    }
    /* Drawer geometry below lg only; ≥1024px the nav is a plain grid column.
       Only visibility is parked in CSS (zero-flash, and it must NOT be a
       transform: GSAP re-parses stylesheet transforms as regular x-px, which
       would fight xPercent in the tween). GSAP owns the slide itself. */
    @media (max-width: 1023.98px) {
      nav {
        position: fixed;
        top: 56px; left: 0; bottom: 0;
        width: min(84vw, 280px);
        z-index: 40;
        border-right: 1px solid var(--color-hairline);
        box-shadow: var(--shadow-card);
        background: var(--color-canvas);
        visibility: hidden;
      }
    }
  `,
  template: `
    <header class="flex h-14 items-center gap-2 border-b border-hairline bg-surface-1 px-3 sm:px-4 z-30" style="box-shadow: var(--shadow-nav);">
      <button
        type="button"
        class="grid h-9 w-9 place-items-center rounded-full border border-hairline-strong bg-surface-1 text-ink hover:border-primary active:scale-95 lg:hidden"
        (click)="toggleDrawer()"
        [attr.aria-expanded]="drawerOpen()"
        aria-label="Ouvrir le menu"
        data-testid="drawer-toggle">
        @if (drawerOpen()) {
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
        } @else {
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        }
      </button>
      <button
        type="button"
        class="flex items-center gap-2 rounded-full bg-transparent text-left active:scale-95 transition-transform"
        (click)="goHome()">
        <span aria-hidden="true" class="grid h-8 w-8 place-items-center rounded-full" style="background: var(--color-cta); color: var(--color-on-cta);">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
            <path d="M3 6h18" /><path d="M16 10a4 4 0 0 1-8 0" />
          </svg>
        </span>
        <span class="truncate max-w-[9rem] text-[15px] font-semibold tracking-[-0.01em] text-ink sm:max-w-none">
          {{ config.current()?.storeName || 'Gestion des vêtements' }}
        </span>
      </button>
      <div class="ml-auto flex items-center gap-2">
        <button
          type="button"
          class="grid h-9 w-9 place-items-center rounded-full border border-hairline-strong bg-surface-1 text-ink-muted hover:border-primary hover:text-primary transition-colors active:scale-95"
          (click)="onToggleTheme($event)"
          [attr.aria-label]="theme.theme() === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'"
          [attr.aria-pressed]="theme.theme() === 'dark'"
          data-testid="theme-toggle">
          @if (theme.theme() === 'dark') {
            <!-- sun (return to light) -->
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
            </svg>
          } @else {
            <!-- moon (go dark) -->
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
            </svg>
          }
        </button>
        <div data-testid="user-menu">
          <button
            class="flex h-9 items-center gap-2 rounded-full border border-hairline-strong bg-surface-1 px-2 text-[13px] font-medium text-ink hover:border-primary transition-colors active:scale-95 sm:px-3"
            [matMenuTriggerFor]="userMenu"
            aria-label="Menu du compte">
            <svg class="sm:hidden" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" />
            </svg>
            <span class="hidden sm:inline">{{ auth.currentUser()?.displayName || auth.currentUser()?.username }}</span>
            <span class="hidden md:block"><span class="status-badge">{{ roleLabel }}</span></span>
          </button>
          <mat-menu #userMenu="matMenu" xPosition="before">
            <button mat-menu-item routerLink="/profile">Mon compte</button>
            <button mat-menu-item (click)="logout()">Se déconnecter</button>
          </mat-menu>
        </div>
      </div>
    </header>
    <div class="relative grid min-h-0 grid-cols-1 lg:grid-cols-[220px_1fr]">
      <!-- Backdrop: only rendered in drawer mode while open -->
      @if (drawerOpen()) {
        <div
          data-backdrop
          class="fixed inset-0 top-14 z-30 lg:hidden"
          style="background: var(--color-overlay);"
          (click)="toggleDrawer()"
          aria-hidden="true"></div>
      }
      <nav
        aria-label="Navigation principale"
        class="border-r border-hairline bg-canvas py-3 overflow-y-auto"
        data-testid="sidenav"
        (click)="onNavClick($event)">
        @for (item of visibleItems(); track item.path) {
          <a [routerLink]="item.path" routerLinkActive="active" class="text-sm">{{ item.label }}</a>
        }
      </nav>
      <main class="min-w-0 overflow-x-auto p-4 sm:p-6">
        <router-outlet />
      </main>
    </div>
  `,
})
export class MainLayout {
  readonly auth = inject(AuthStore);
  readonly config = inject(ConfigStore);
  readonly theme = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly visibleItems = computed(() => {
    const role = this.auth.currentUser()?.role;
    return NAV_ITEMS.filter((item) => item.roles.length === 0 || item.roles.includes(role as UserRole));
  });

  readonly drawerOpen = signal(false);

  private readonly desktopMq =
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)') : null;

  constructor() {
    // Leaving drawer range while open: drop the GSAP transform so the nav
    // falls back to its CSS grid-column layout, then reset state.
    const onMq = () => {
      if (!this.desktopMq?.matches) return;
      const nav = this.host.nativeElement.querySelector<HTMLElement>('nav');
      if (nav) gsap.set(nav, { clearProps: 'transform,visibility,opacity' });
      this.drawerOpen.set(false);
    };
    this.desktopMq?.addEventListener('change', onMq);
    this.destroyRef.onDestroy(() => this.desktopMq?.removeEventListener('change', onMq));

    // Drawer slide (spatial continuity). CSS parks the drawer off-canvas;
    // opening slides it in, closing slides it out BEFORE the state flips so
    // the exit keeps its animation.
    afterRenderEffect((onCleanup) => {
      const open = this.drawerOpen();
      const root = this.host.nativeElement;
      const nav = root.querySelector<HTMLElement>('nav');
      const backdrop = root.querySelector<HTMLElement>('[data-backdrop]');
      console.log('[drawer] effect open=', open, 'desktop=', !!this.desktopMq?.matches, 'nav=', !!nav);
      if (this.desktopMq?.matches) {
        if (nav) gsap.set(nav, { clearProps: 'transform,visibility,opacity' });
        return;
      }
      if (!nav) return;
      onCleanup(() => {});
      if (open && prefersReducedMotion()) {
        gsap.set(nav, { xPercent: 0, autoAlpha: 1 });
        if (backdrop) gsap.set(backdrop, { autoAlpha: 1 });
      } else if (open) {
        gsap.fromTo(
          nav,
          { xPercent: -100, autoAlpha: 0 },
          { xPercent: 0, autoAlpha: 1, duration: 0.3, ease: 'power3.out', overwrite: 'auto' },
        );
        if (backdrop) gsap.fromTo(backdrop, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, overwrite: 'auto' });
      } else {
        gsap.set(nav, { xPercent: -100, autoAlpha: 0 });
      }
    });
  }

  toggleDrawer(): void {
    if (this.drawerOpen()) {
      this.closeDrawer();
    } else {
      this.drawerOpen.set(true);
    }
  }

  /** Theme switch — icon morphs in (rotating), theme tokens swap instantly. */
  onToggleTheme(ev: MouseEvent): void {
    const mode = this.theme.toggle();
    const btn = ev.currentTarget as HTMLElement | null;
    const icon = btn?.querySelector('svg');
    if (icon && !prefersReducedMotion()) {
      gsap.fromTo(
        icon,
        { rotate: mode === 'dark' ? -90 : 90, scale: 0.5, autoAlpha: 0.3 },
        {
          rotate: 0,
          scale: 1,
          autoAlpha: 1,
          duration: 0.35,
          ease: 'back.out(1.7)',
          clearProps: 'transform,opacity,visibility',
          overwrite: 'auto',
        },
      );
    }
  }

  private closeDrawer(): void {
    const nav = this.host.nativeElement.querySelector<HTMLElement>('nav');
    const finish = () => this.drawerOpen.set(false);
    if (prefersReducedMotion() || this.desktopMq?.matches || !nav) {
      finish();
      return;
    }
    gsap.to(nav, {
      xPercent: -100,
      autoAlpha: 0,
      duration: 0.24,
      ease: 'power2.in',
      overwrite: 'auto',
      onComplete: finish,
    });
  }

  /** Anchor clicks in the drawer close it (mobile). */
  onNavClick(ev: MouseEvent): void {
    const link = (ev.target as HTMLElement).closest?.('a');
    if (link && this.drawerOpen()) this.closeDrawer();
  }

  get roleLabel(): string {
    return roleLabelOf(this.auth.currentUser()?.role ?? '');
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
