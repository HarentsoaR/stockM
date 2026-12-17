import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { pctLabel } from './dashboard.data';

/**
 * Period-over-period delta pill (+12,4 % / −3,1 % / —). Neutral by default
 * when periods are not comparable or the move rounds to zero.
 */
@Component({
  selector: 'app-delta-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: inline-flex; }
    .delta {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 2px 7px;
      border-radius: var(--radius-pill);
      font-family: var(--font-text);
      font-size: 11.5px;
      font-weight: 700;
      line-height: 1.45;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .delta--up {
      color: var(--color-success);
      background: color-mix(in srgb, var(--color-success) 14%, transparent);
    }
    .delta--down {
      color: var(--color-danger);
      background: color-mix(in srgb, var(--color-danger) 13%, transparent);
    }
    .delta--flat {
      color: var(--color-ink-tertiary);
      background: var(--color-surface-2);
    }
    svg { flex: none; }
  `,
  template: `
    <span
      class="delta"
      [class.delta--up]="state() === 'up'"
      [class.delta--down]="state() === 'down'"
      [class.delta--flat]="state() === 'flat' || state() === 'none'">
      @if (state() === 'up') {
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M7 17 17 7M9 7h8v8" />
        </svg>
      } @else if (state() === 'down') {
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M7 7l10 10M17 9v8H9" />
        </svg>
      }
      {{ label() }}
    </span>
  `,
})
export class DeltaBadge {
  readonly delta = input<number | null>(null);

  readonly state = computed<'up' | 'down' | 'flat' | 'none'>(() => {
    const v = this.delta();
    if (v === null || !Number.isFinite(v)) return 'none';
    if (Math.abs(v) < 0.05) return 'flat';
    return v > 0 ? 'up' : 'down';
  });

  readonly label = computed(() => pctLabel(this.delta()));
}
