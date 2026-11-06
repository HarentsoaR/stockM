import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder page — implemented in the feature phases. */
@Component({
  selector: 'app-pos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [],
  template: `<h1>Encaissement</h1>`,
})
export class PosPage {}
