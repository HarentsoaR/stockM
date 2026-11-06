import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder page — implemented in the feature phases. */
@Component({
  selector: 'app-sale-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [],
  template: `<h1>Détail de vente</h1>`,
})
export class SaleDetailPage {}
