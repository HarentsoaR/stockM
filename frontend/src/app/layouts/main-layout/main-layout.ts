import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/** App shell — wireframe replaced by the full layout in the next phase. */
@Component({
  selector: 'app-main-layout',
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header data-testid="topbar" class="flex h-14 items-center border-b border-hairline bg-canvas px-4">
      <span class="text-sm text-ink">Gestion des vêtements</span>
    </header>
    <main class="p-6">
      <router-outlet />
    </main>
  `,
})
export class MainLayout {}
