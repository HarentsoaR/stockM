import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { InventoryApi } from '../../core/services/inventory.api';
import { MovementType, MovementView } from '../../core/models/inventory';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { StoreDatePipe } from '../../shared/pipes/store-date.pipe';
import { Paginator } from '../../shared/pagination';
import { movementDirectionLabel, movementTypeLabel } from '../../shared/labels';

@Component({
  selector: 'app-movements',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatSelectModule, StoreDatePipe, Paginator],
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="type-display m-0 text-[28px] text-ink">Journal des mouvements</h1>
        <p class="mt-1 mb-0 text-sm text-ink-subtle">
          Journal immuable — lectures seules. Entrées, ventes, ajustements et retours.
        </p>
      </div>
      <a routerLink="/inventory" class="back-link">← Inventaire</a>
    </div>

    <section class="card mt-4 p-4">
      <form [formGroup]="form" class="grid gap-3 sm:grid-cols-4">
        <label class="grid gap-1 text-[13px] text-ink-muted">Type
          <mat-select formControlName="type" panelClass="dark-panel" (selectionChange)="reload()">
            <mat-option value="">Tous</mat-option>
            <mat-option value="INITIAL_ENTRY">Entrée initiale</mat-option>
            <mat-option value="PURCHASE_ENTRY">Achat fournisseur</mat-option>
            <mat-option value="MANUAL_INCREASE">Augmentation</mat-option>
            <mat-option value="MANUAL_DECREASE">Diminution</mat-option>
            <mat-option value="SALE">Vente</mat-option>
            <mat-option value="CUSTOMER_RETURN">Retour client</mat-option>
          </mat-select>
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Sens
          <mat-select formControlName="direction" panelClass="dark-panel" (selectionChange)="reload()">
            <mat-option value="">Tous</mat-option>
            <mat-option value="IN">Entrée</mat-option>
            <mat-option value="OUT">Sortie</mat-option>
          </mat-select>
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Du
          <input formControlName="dateFrom" type="datetime-local" class="login-input" (change)="reload()" />
        </label>
        <label class="grid gap-1 text-[13px] text-ink-muted">Au
          <input formControlName="dateTo" type="datetime-local" class="login-input" (change)="reload()" />
        </label>
      </form>

      <div class="mt-4 overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="text-left text-[12px] text-ink-tertiary">
              <th class="py-2 pr-3">Date</th><th class="py-2 pr-3">Produit</th><th class="py-2 pr-3">Réf.</th>
              <th class="py-2 pr-3">Type</th><th class="py-2 pr-3">Sens</th><th class="py-2 pr-3">Qté</th>
              <th class="py-2 pr-3">Après</th><th class="py-2 pr-3">Par</th>
            </tr>
          </thead>
          <tbody>
            @for (m of items(); track m.id) {
              <tr class="border-t border-hairline">
                <td class="py-2 pr-3 text-ink-muted">{{ m.createdAt | appDate }}</td>
                <td class="py-2 pr-3">{{ m.productName }}</td>
                <td class="py-2 pr-3 font-mono-refs">{{ m.variantReference }}</td>
                <td class="py-2 pr-3">{{ typeLabel(m.movementType) }}</td>
                <td class="py-2 pr-3"><span class="status-badge">{{ directionLabel(m.direction) }}</span></td>
                <td class="py-2 pr-3">{{ m.quantity }}</td>
                <td class="py-2 pr-3">{{ m.resultingQuantity }}</td>
                <td class="py-2 pr-3 text-ink-muted">{{ m.createdBy }}</td>
              </tr>
            } @empty {
              <tr><td colspan="8" class="py-8 text-center text-ink-tertiary">Aucun mouvement.</td></tr>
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
export class MovementsPage {
  private readonly api = inject(InventoryApi);
  private readonly fb = inject(FormBuilder);

  readonly items = signal<MovementView[]>([]);
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);

  readonly form = this.fb.nonNullable.group({
    type: [''],
    direction: [''],
    dateFrom: [''],
    dateTo: [''],
  });

  constructor() {
    this.reload();
  }

  reload(): void {
    const v = this.form.getRawValue();
    this.api.movements(
      {
        type: (v.type || undefined) as MovementType | undefined,
        direction: (v.direction || undefined) as 'IN' | 'OUT' | undefined,
        dateFrom: v.dateFrom ? new Date(v.dateFrom).toISOString() : undefined,
        dateTo: v.dateTo ? new Date(v.dateTo).toISOString() : undefined,
      },
      { page: this.page(), size: 20, sort: 'createdAt,desc' },
    ).subscribe({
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

  /** Wire enum → French display label (display only). */
  directionLabel(direction: string): string {
    return movementDirectionLabel(direction);
  }

  typeLabel(type: string): string {
    return movementTypeLabel(type);
  }
}
