import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder page — implemented in the feature phases. */
@Component({
  selector: 'app-low-stock',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [],
  template: `<h1>Stock faible</h1>`,
})
export class LowStockPage {}
