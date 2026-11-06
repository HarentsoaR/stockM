import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder page — implemented in the feature phases. */
@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [],
  template: `<h1>Tableau de bord</h1>`,
})
export class DashboardPage {}
