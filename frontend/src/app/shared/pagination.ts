import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/**
 * Compact pagination footer for every server-paginated list.
 * Page indices are 0-based (backend Pageable convention).
 */
@Component({
  selector: 'app-paginator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [],
  template: `
    @if (totalPages() > 1) {
      <div class="flex items-center justify-between pt-4">
        <span class="text-[12px]" style="color: var(--color-ink-tertiary);">
          {{ page() + 1 }} / {{ totalPages() }} — {{ totalElements() }} résultat{{ totalElements() > 1 ? 's' : '' }}
        </span>
        <div class="flex gap-2">
          <button type="button" class="page-btn" [disabled]="page() === 0" (click)="goPage.emit(page() - 1)">
            ← Précédent
          </button>
          <button
            type="button"
            class="page-btn"
            [disabled]="page() >= totalPages() - 1"
            (click)="goPage.emit(page() + 1)">
            Suivant →
          </button>
        </div>
      </div>
    }
  `,
})
export class Paginator {
  readonly page = input.required<number>();
  readonly totalPages = input.required<number>();
  readonly totalElements = input.required<number>();
  readonly goPage = output<number>();
}
