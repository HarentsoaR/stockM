import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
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
  imports: [StoreDatePipe, Paginator],
  template: `
    <h1 class="type-display m-0 text-[28px] text-ink">Journal d'audit</h1>
    <p class="mt-1 text-sm text-ink-subtle">ADMIN uniquement. Actions sensibles, plus récentes d'abord, lecture seule.</p>

    <section class="card mt-4 p-4">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="text-left text-[12px] text-ink-tertiary">
              <th class="py-2 pr-3">Date</th><th class="py-2 pr-3">Acteur</th><th class="py-2 pr-3">Action</th>
              <th class="py-2 pr-3">Entité</th><th class="py-2 pr-3">Détail</th>
            </tr>
          </thead>
          <tbody>
            @for (a of items(); track a.id) {
              <tr class="border-t border-hairline">
                <td class="py-2 pr-3 text-ink-muted whitespace-nowrap">{{ a.createdAt | appDate }}</td>
                <td class="py-2 pr-3">{{ a.actorName }}</td>
                <td class="py-2 pr-3"><span class="status-badge">{{ actionLabel(a.action) }}</span></td>
                <td class="py-2 pr-3 text-ink-tertiary" [title]="a.entityId ?? ''">{{ entityLabel(a.entityType) }}</td>
                <td class="py-2 pr-3 text-ink-muted">{{ detailLabel(a.action, a.details) }}</td>
              </tr>
            } @empty {
              <tr><td colspan="5" class="py-8 text-center text-ink-tertiary">Aucune entrée.</td></tr>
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

  constructor() {
    this.reload();
  }

  reload(): void {
    this.api.list({ page: this.page(), size: 20 }).subscribe({
      next: (res) => {
        this.items.set(res.items);
        this.page.set(res.page);
        this.totalPages.set(res.totalPages);
        this.totalElements.set(res.totalElements);
      },
      error: () => {},
    });
  }

  goToPage(p: number): void {
    this.page.set(p);
    this.reload();
  }
}
