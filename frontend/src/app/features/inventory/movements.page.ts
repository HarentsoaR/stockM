import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder page — implemented in the feature phases. */
@Component({
  selector: 'app-movements',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [],
  template: `<h1>Mouvements de stock</h1>`,
})
export class MovementsPage {}
