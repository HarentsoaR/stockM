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
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { MatMenuModule } from '@angular/material/menu';
import { filter } from 'rxjs';
import { gsap } from 'gsap';
import { AuthStore } from '../../core/services/auth.store';
import { ConfigStore } from '../../core/services/config.store';
import { SessionService } from '../../core/services/session.service';
import { ThemeService } from '../../core/services/theme.service';
import { UserRole } from '../../core/models/auth';
import { prefersReducedMotion } from '../../shared/motion';
import { roleLabel as roleLabelOf } from '../../shared/labels';

interface NavLink {
  path: string;
  label: string;
  roles: UserRole[]; // empty = all authenticated roles
}

interface NavGroup {
  label: string;
  links: NavLink[];
}

/**
 * Grouped information architecture for the top bar. Groups with a single
 * visible entry for the current role collapse to a plain link; the rest
 * become dropdown menus.
 */
const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Tableau de bord',
    links: [{ path: '/dashboard', label: 'Tableau de bord', roles: ['ADMIN', 'MANAGER'] }],
  },
  {
    label: 'Ventes',
    links: [
      { path: '/pos', label: 'Encaissement', roles: [] },
      { path: '/history', label: 'Historique des ventes', roles: [] },
    ],
  },
  {
    label: 'Catalogue',
    links: [
      { path: '/products', label: 'Catalogue & stock', roles: ['ADMIN', 'MANAGER'] },
      { path: '/catalog-data', label: 'Données de référence', roles: ['ADMIN', 'MANAGER'] },
    ],
  },
  {
    label: 'Administration',
    links: [
      { path: '/users', label: 'Utilisateurs', roles: ['ADMIN'] },
      { path: '/audit-log', label: "Journal d'audit", roles: ['ADMIN'] },
      { path: '/settings', label: 'Paramètres', roles: ['ADMIN'] },
    ],
  },
];

/**
 * App shell: sticky 56px brand bar carrying the grouped top navigation
 * (dropdowns at ≥1024px), theme toggle and account menu; content spans
 * the full canvas underneath.
 *
 * Responsive: below 1024px the navigation moves into an off-canvas drawer
 * driven by the hamburger. GSAP carries only the drawer slide and backdrop
 * fade; everything else stays CSS.
 */
@Component({
  selector: 'app-main-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatMenuModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; min-height: 100vh; }

    /* Top navigation — the catalogue tab language: quiet labels, ink on
       hover, and a 2px brand underline marking the current section. The
       underline sits on the header hairline, so the bar reads as one
       continuous rule instead of a row of pills. */
    .top-nav {
      align-self: stretch;
      align-items: stretch;
      gap: 2px;
    }
    .top-nav a,
    .top-nav .nav-trigger {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 100%;
      padding: 0 14px;
      border: 0;
      border-bottom: 2px solid transparent;
      background: transparent;
      border-radius: 0;
      color: var(--color-ink-muted);
      font-family: var(--font-text);
      font-size: 13px;
      font-weight: 600;
      letter-spacing: var(--tracking-brand);
      text-decoration: none;
      cursor: pointer;
      white-space: nowrap;
      transition: color 0.15s ease-out, border-color 0.15s ease-out;
    }
    .top-nav a:hover,
    .top-nav .nav-trigger:hover { color: var(--color-ink); }
    .top-nav a.active,
    .top-nav .is-group-active {
      color: var(--color-primary);
      border-bottom-color: var(--color-primary);
      font-weight: 700;
    }
    .top-nav .chevron {
      transition: transform 0.15s ease-out;
      opacity: 0.75;
    }
    .top-nav .nav-trigger[aria-expanded='true'] .chevron { transform: rotate(180deg); }

    /* Drawer — mobile/tablet only. CSS parks it off-canvas and hides it;
       GSAP owns the slide (never a stylesheet transform, which GSAP would
       re-parse as x-px and fight). */
    .drawer-nav {
      position: fixed;
      top: 56px;
      left: 0;
      bottom: 0;
      width: min(84vw, 300px);
      z-index: 40;
      padding: 10px 12px 20px;
      overflow-y: auto;
      background: var(--color-surface-1);
      border-right: 1px solid var(--color-hairline);
      box-shadow: var(--shadow-float);
      visibility: hidden;
    }
    .drawer-nav a {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 14px;
      margin: 1px 0;
      border-radius: var(--radius-btn);
      color: var(--color-ink-muted);
      text-decoration: none;
      font-size: 14px;
      font-weight: 500;
      transition: background-color 0.15s ease-out, color 0.15s ease-out;
    }
    .drawer-nav a:hover { background: var(--color-surface-2); color: var(--color-ink); }
    .drawer-nav a.active {
      background: var(--color-primary-soft);
      color: var(--color-primary);
      font-weight: 700;
    }
    .nav-group-label {
      margin: 16px 14px 6px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--color-ink-tertiary);
    }
  `,
  template: `
    <header
      class="sticky top-0 z-50 border-b border-hairline bg-surface-1"
      style="box-shadow: var(--shadow-nav);">
      <div class="flex h-14 items-center gap-2 px-3 sm:px-5">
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
          <span class="truncate max-w-[8rem] text-[15px] font-semibold text-ink sm:max-w-[14rem]">
            {{ config.current()?.storeName || 'Gestion des vêtements' }}
          </span>
        </button>

        <!-- Desktop navigation: one link per single-entry group, menus otherwise -->
        <nav
          aria-label="Navigation principale"
          class="top-nav ml-4 hidden lg:flex"
          (click)="onNavClick($event)">
          @for (group of visibleGroups(); track group.label) {
            @if (group.links.length === 1) {
              <a [routerLink]="group.links[0].path" routerLinkActive="active">{{ group.links[0].label }}</a>
            } @else {
              <button
                type="button"
                class="nav-trigger"
                [class.is-group-active]="isGroupActive(group)"
                [matMenuTriggerFor]="groupMenu"
                [attr.aria-label]="group.label">
                {{ group.label }}
                <svg class="chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
              <mat-menu #groupMenu="matMenu">
                @for (link of group.links; track link.path) {
                  <button mat-menu-item [routerLink]="link.path" routerLinkActive="active">{{ link.label }}</button>
                }
              </mat-menu>
            }
          }
        </nav>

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
              <button mat-menu-item routerLink="/profile">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
                     style="display: inline-block; vertical-align: -3px; margin-right: 8px;">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21a8 8 0 0 1 16 0" />
                </svg>
                Mon compte
              </button>
              <button mat-menu-item (click)="logout()">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
                     style="display: inline-block; vertical-align: -3px; margin-right: 8px;">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <path d="m16 17 5-5-5-5" />
                  <path d="M21 12H9" />
                </svg>
                Se déconnecter
              </button>
            </mat-menu>
          </div>
        </div>
      </div>
    </header>

    <div class="relative min-h-0">
      @if (drawerOpen()) {
        <div
          data-backdrop
          class="fixed inset-0 top-14 z-40 lg:hidden"
          style="background: var(--color-overlay);"
          (click)="toggleDrawer()"
          aria-hidden="true"></div>
      }
      <nav
        aria-label="Navigation principale (menu)"
        class="drawer-nav lg:hidden"
        data-drawer
        data-testid="sidenav"
        (click)="onNavClick($event)">
        @for (group of visibleGroups(); track group.label) {
          @if (group.links.length === 1) {
            <a [routerLink]="group.links[0].path" routerLinkActive="active">{{ group.links[0].label }}</a>
          } @else {
            <p class="nav-group-label m-0">{{ group.label }}</p>
            @for (link of group.links; track link.path) {
              <a [routerLink]="link.path" routerLinkActive="active">{{ link.label }}</a>
            }
          }
        }
      </nav>

      <main class="mx-auto w-full max-w-[1560px] min-w-0 p-4 sm:p-6 lg:px-8 lg:py-8">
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

  /** Groups filtered by the signed-in role, empty groups dropped. */
  readonly visibleGroups = computed(() => {
    const role = this.auth.currentUser()?.role;
    return NAV_GROUPS.map((group) => ({
      label: group.label,
      links: group.links.filter(
        (link) => link.roles.length === 0 || link.roles.includes(role as UserRole),
      ),
    })).filter((group) => group.links.length > 0);
  });

  readonly drawerOpen = signal(false);

  /** Current path, so group triggers can light up for any child route. */
  private readonly currentPath = signal('/');

  private readonly desktopMq =
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)') : null;

  constructor() {
    const navSub = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => this.currentPath.set(this.router.url.split('?')[0]));
    this.currentPath.set(this.router.url.split('?')[0]);
    this.destroyRef.onDestroy(() => navSub.unsubscribe());

    // Leaving drawer range while open: drop the GSAP transform so the nav
    // falls back to its CSS layout, then reset state.
    const onMq = () => {
      if (!this.desktopMq?.matches) return;
      const nav = this.drawerElement();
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
      const nav = this.drawerElement();
      const backdrop = this.host.nativeElement.querySelector<HTMLElement>('[data-backdrop]');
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

  /** True when the current URL belongs to one of the group's links. */
  isGroupActive(group: NavGroup): boolean {
    const url = this.currentPath();
    return group.links.some((link) => url === link.path || url.startsWith(`${link.path}/`));
  }

  private drawerElement(): HTMLElement | null {
    return this.host.nativeElement.querySelector<HTMLElement>('nav[data-drawer]');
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
    const nav = this.drawerElement();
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
