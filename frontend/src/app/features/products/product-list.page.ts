import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder page — implemented in the feature phases. */
@Component({
  selector: 'app-product-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [],
  template: `<h1>Produits</h1>`,
})
export class ProductListPage {}
