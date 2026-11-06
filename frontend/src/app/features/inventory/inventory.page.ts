import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder page — implemented in the feature phases. */
@Component({
  selector: 'app-inventory',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [],
  template: `<h1>Inventaire</h1>`,
})
export class InventoryPage {}
