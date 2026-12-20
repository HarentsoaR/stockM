import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { AuditLogApi } from '../../core/services/settings.api';
import { AuditLogView } from '../../core/models/settings';
import { StoreDatePipe } from '../../shared/pipes/store-date.pipe';
import { Paginator } from '../../shared/pagination';
import {
  auditActionLabel as auditActionLabelOf,
  auditDetailLabel,
  auditEntityLabel as auditEntityLabelOf,
} from '../../shared/labels';

@Component({
  selector: 'app-audit',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, StoreDatePipe, Paginator],
  styles: `
    .audit-search {
      position: relative;
      flex: 1 1 280px;
      max-width: 420px;
    }
    .audit-search > svg {
      position: absolute;
      left: 12px;
      top: 50%;
      transform: translateY(-50%);
      color: var(--color-ink-tertiary);
      pointer-events: none;
    }
    .audit-search .login-input {
      width: 100%;
      padding-left: 36px;
      padding-right: 38px;
    }
    .audit-search .search-clear {
      position: absolute;
      right: 3px;
      top: 50%;
      transform: translateY(-50%);
      width: 32px;
      height: 32px;
    }
    .audit-summary {
      margin: 0;
      font-size: 12.5px;
      color: var(--color-ink-tertiary);
      font-variant-numeric: tabular-nums;
    }
    @media (max-width: 639px) {
      table, tbody { display: block; }
      thead { display: none; }
      tbody tr.audit-row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 4px 10px;
        padding: 12px 0;
      }
      tbody tr.audit-row > td { display: block; padding: 0; min-width: 0; }
      .audit-row .c-date { grid-column: 1; grid-row: 1; font-size: 12px; }
      .audit-row .c-action { grid-column: 2; grid-row: 1; justify-self: end; }
      .audit-row .c-actor { grid-column: 1 / -1; grid-row: 2; font-weight: 600; }
      .audit-row .c-entity { grid-column: 1 / -1; grid-row: 3; }
      .audit-row .c-detail { grid-column: 1 / -1; grid-row: 4; }
    }
  `,
  template: `
    <h1 class="type-display m-0 text-[28px] text-ink">Journal d'audit</h1>
    <p class="mt-1 text-sm text-ink-subtle">Actions sensibles, plus récentes d'abord, lecture seule.</p>

    <section class="card mt-4 p-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="audit-search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            [formControl]="searchControl"
            class="login-input"
            type="search"
            placeholder="Acteur, action, entité, détail…"
            aria-label="Rechercher dans le journal d'audit" />
          @if (searchControl.value) {
            <button type="button" class="icon-action search-clear" (click)="clearSearch()"
                    aria-label="Effacer la recherche">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          }
        </div>
        @if (!loading()) {
          <p class="audit-summary">
            {{ totalElements() }} entrée{{ totalElements() > 1 ? 's' : '' }}@if (searchText().trim()) { · filtre « {{ searchText().trim() }} » }
          </p>
        }
      </div>

      <div class="mt-3 overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="text-left text-[12px] text-ink-tertiary">
              <th class="py-2 pr-3">Date</th><th class="py-2 pr-3">Acteur</th><th class="py-2 pr-3">Action</th>
              <th class="py-2 pr-3">Entité</th><th class="py-2 pr-3">Détail</th>
            </tr>
          </thead>
          <tbody>
            @if (loading()) {
              <tr>
                <td colspan="5" class="py-8 text-center text-ink-tertiary">Chargement…</td>
              </tr>
            } @else {
              @for (a of items(); track a.id) {
                <tr class="audit-row border-t border-hairline">
                  <td class="c-date py-2 pr-3 text-ink-muted whitespace-nowrap">{{ a.createdAt | appDate }}</td>
                  <td class="c-actor py-2 pr-3">{{ a.actorName }}</td>
                  <td class="c-action py-2 pr-3"><span class="status-badge">{{ actionLabel(a.action) }}</span></td>
                  <td class="c-entity py-2 pr-3 text-ink-tertiary" [title]="a.entityId ?? ''">{{ entityLabel(a.entityType) }}</td>
                  <td class="c-detail py-2 pr-3 text-ink-muted">{{ detailLabel(a.action, a.details) }}</td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5" class="py-8 text-center text-ink-tertiary">
                    @if (searchText().trim()) {
                      Aucune entrée pour « {{ searchText().trim() }} ».
                    } @else {
                      Aucune entrée.
                    }
                  </td>
                </tr>
              }
            }
          </tbody>
        </table>
      </div>

      <app-paginator
        [page]="page()" [totalPages]="totalPages()" [totalElements]="totalElements()"
        (goPage)="goToPage($event)" />
    </section>
  `,
})
export class AuditPage {
  private readonly api = inject(AuditLogApi);
  private readonly destroyRef = inject(DestroyRef);

  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly searchText = signal('');
  readonly loading = signal(true);

  /** Wire enum + English detail templates → French display text. */
  actionLabel(action: string): string {
    return auditActionLabelOf(action);
  }
  entityLabel(entityType: string): string {
    return auditEntityLabelOf(entityType);
  }
  detailLabel(action: string, details: string | null): string {
    return auditDetailLabel(action, details) || '—';
  }

  readonly items = signal<AuditLogView[]>([]);
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);

  private seq = 0;

  constructor() {
    this.searchControl.valueChanges
      .pipe(debounceTime(180), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        this.searchText.set(value);
        this.page.set(0);
        this.reload();
      });
    this.reload();
  }

  clearSearch(): void {
    this.searchControl.setValue('');
  }

  reload(): void {
    const seq = ++this.seq;
    const query = this.searchText().trim();
    this.loading.set(true);
    this.api.list(query ? { search: query } : undefined, { page: this.page(), size: 20 }).subscribe({
      next: (res) => {
        if (seq !== this.seq) return;
        this.items.set(res.items);
        this.page.set(res.page);
        this.totalPages.set(res.totalPages);
        this.totalElements.set(res.totalElements);
        this.loading.set(false);
      },
      error: () => {
        if (seq === this.seq) this.loading.set(false);
      },
    });
  }

  goToPage(p: number): void {
    this.page.set(p);
    this.reload();
  }
}
