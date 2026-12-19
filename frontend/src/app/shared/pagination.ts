import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/**
 * Compact pagination footer for every server-paginated list.
 * Page indices are 0-based (backend Pageable convention). Previous/next
 * are icon actions with hover tooltips; the current page/total count and
 * total results stay visible as text for orientation.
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
        <div class="flex items-center gap-1">
          <button type="button" class="icon-action" [disabled]="page() === 0"
                  (click)="goPage.emit(page() - 1)"
                  data-tip="Page précédente" aria-label="Page précédente">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <button type="button" class="icon-action" [disabled]="page() >= totalPages() - 1"
                  (click)="goPage.emit(page() + 1)"
                  data-tip="Page suivante" aria-label="Page suivante">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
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
