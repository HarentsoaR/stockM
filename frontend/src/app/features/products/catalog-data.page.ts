import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder page — implemented in the feature phases. */
@Component({
  selector: 'app-catalog-data',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [],
  template: `<h1>Données de référence</h1>`,
})
export class CatalogDataPage {}
