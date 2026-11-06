import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder page — implemented in the feature phases. */
@Component({
  selector: 'app-product-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [],
  template: `<h1>Fiche produit</h1>`,
})
export class ProductDetailPage {}
