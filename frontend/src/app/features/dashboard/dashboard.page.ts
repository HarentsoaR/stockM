import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder } from '@angular/forms';
import { MatSelectModule } from '@angular/material/select';
import { DashboardApi } from '../../core/services/dashboard.api';
import { ThemeService } from '../../core/services/theme.service';
import { DailyPoint, MonthlyPoint, TodaySummary, TopProduct } from '../../core/models/dashboard';
import { InventoryItemView } from '../../core/models/inventory';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { NgxEchartsModule } from 'ngx-echarts';
import { provideEchartsCore } from 'ngx-echarts';
import * as echarts from 'echarts';

@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, ReactiveFormsModule, MatSelectModule, MoneyPipe, NgxEchartsModule],
  providers: [provideEchartsCore({ echarts })],
  template: `
    <h1 class="type-display m-0 text-[28px] text-ink">Tableau de bord</h1>
    <p class="mt-1 text-sm text-ink-subtle">Chiffre d'affaires encaissé, ventes annulées exclues.</p>

    @if (summary(); as s) {
      <div class="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <article class="card p-4">
          <p class="m-0 text-[12px] uppercase tracking-wide text-ink-tertiary">CA aujourd'hui</p>
          <p class="m-0 mt-1 text-[24px] font-semibold text-ink">{{ s.revenueToday | appMoney }}</p>
          <p class="mb-0 mt-1 text-[12px] text-ink-subtle">{{ s.completedSalesToday }} vente(s) · {{ s.cancelledSalesToday }} annulée(s)</p>
        </article>
        <article class="card p-4">
          <p class="m-0 text-[12px] uppercase tracking-wide text-ink-tertiary">Remises aujourd'hui</p>
          <p class="m-0 mt-1 text-[24px] font-semibold text-ink">{{ s.discountsToday | appMoney }}</p>
        </article>
        <article class="card p-4">
          <p class="m-0 text-[12px] uppercase tracking-wide text-ink-tertiary">Panier moyen (aujourd'hui)</p>
          <p class="m-0 mt-1 text-[24px] font-semibold text-ink">{{ s.averageTicket | appMoney }}</p>
        </article>
        <article class="card p-4">
          <p class="m-0 text-[12px] uppercase tracking-wide text-ink-tertiary">Stock faible</p>
          <p class="m-0 mt-1 text-[24px] font-semibold text-ink">{{ lowStock().length }} variante(s)</p>
          <a href="/products?tab=stock" class="text-[12px] text-ink-subtle hover:text-ink">Voir la liste</a>
        </article>
        <article class="card p-4">
          <p class="m-0 text-[12px] uppercase tracking-wide text-ink-tertiary">Top produit (12 mois)</p>
          <p class="m-0 mt-1 text-sm text-ink">{{ topProducts()[0]?.productName || '—' }}</p>
          <p class="mb-0 mt-1 text-[12px] text-ink-subtle">{{ topProducts()[0]?.unitsSold ?? 0 }} unités · {{ topProducts()[0]?.revenue | appMoney }}</p>
        </article>
      </div>
    }

    <div class="mt-4 grid gap-4 lg:grid-cols-2">
      <section class="card p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="m-0 text-base text-ink">CA par jour ({{ dailyDays() }} jours)</h2>
          <label class="text-[13px] text-ink-muted">Période
            <select
              [value]="dailyDays()"
              (change)="setDailyDays($any($event.target).valueAsNumber)"
              class="login-input w-28">
              <option [value]="7">7 jours</option>
              <option [value]="14">14 jours</option>
              <option [value]="30">30 jours</option>
            </select>
          </label>
        </div>
        <div echarts [options]="dailyOption()" [loading]="loading()" [loadingOpts]="loadingOpts()" class="mt-2 h-[280px] w-full"></div>
      </section>

      <section class="card p-4">
        <h2 class="m-0 text-base text-ink">CA par mois — 12 derniers mois</h2>
        <div echarts [options]="monthlyOption()" [loading]="loading()" [loadingOpts]="loadingOpts()" class="mt-2 h-[280px] w-full"></div>
      </section>
    </div>

    <div class="mt-4 grid gap-4 lg:grid-cols-2">
      <section class="card p-4">
        <h2 class="m-0 text-base text-ink">Meilleurs produits (ventes en unités)</h2>
        <div echarts [options]="topOption()" [loading]="loading()" [loadingOpts]="loadingOpts()" class="mt-2 h-[260px] w-full"></div>
      </section>

      <section class="card p-4">
        <h2 class="m-0 text-base text-ink">Stock faible</h2>
        @if (lowStock().length) {
          <ul class="mt-2 divide-y divide-[var(--color-hairline)] text-sm">
            @for (item of lowStock().slice(0, 5); track item.variantId) {
              <li class="flex items-center justify-between py-2">
                <span>{{ item.productName }} <span class="text-ink-tertiary">({{ item.reference }})</span></span>
                <span class="status-badge">{{ item.stockQuantity }}</span>
              </li>
            }
          </ul>
        } @else {
          <p class="text-sm text-ink-tertiary">Aucune variante sous le seuil.</p>
        }
      </section>
    </div>
  `,
})
export class DashboardPage {
  private readonly api = inject(DashboardApi);

  readonly summary = signal<TodaySummary | null>(null);
  readonly daily = signal<DailyPoint[]>([]);
  readonly monthly = signal<MonthlyPoint[]>([]);
  readonly topProducts = signal<TopProduct[]>([]);
  readonly lowStock = signal<InventoryItemView[]>([]);
  readonly dailyDays = signal(14);
  readonly loading = signal(false);

  /** Chart colors read from the live theme tokens; recomputed on theme switch. */
  private readonly themeSvc = inject(ThemeService);
  private readonly chartTheme = signal(0);
  private palette() {
    const s = getComputedStyle(document.documentElement);
    const v = (n: string) => s.getPropertyValue(n).trim();
    return {
      ink: v('--color-ink'),
      subtle: v('--color-ink-subtle'),
      grid: v('--color-hairline'),
      accent: v('--color-primary') || '#00274c',
      accentSoft: v('--color-accent') || '#ffdb57',
      success: v('--color-success') || '#0e7a5a',
    };
  }

  readonly dailyOption = computed(() => {
    this.chartTheme(); // re-run when the theme switches
    return this.lineChart(
      this.daily().map((d) => d.day),
      this.daily().map((d) => d.revenue),
    );
  });

  /** Branded ECharts loading state (defaults are black text / red spinner). */
  readonly loadingOpts = computed(() => {
    this.chartTheme();
    const p = this.palette();
    return {
      textColor: p.ink,
      color: p.accent,
      maskColor: 'transparent',
      textFontFamily: 'Inter, sans-serif',
      textFontSize: 13,
      spinnerRadius: 8,
      lineWidth: 3,
    };
  });

  readonly monthlyOption = computed(() => {
    this.chartTheme();
    return this.lineChart(
      this.monthly().map((m) => m.month),
      this.monthly().map((m) => m.revenue),
    );
  });

  readonly topOption = computed(() => {
    this.chartTheme();
    return {
      tooltip: { trigger: 'item' },
      xAxis: { type: 'value', splitLine: { lineStyle: { color: this.palette().grid } }, axisLabel: { color: this.palette().subtle } },
      yAxis: {
        type: 'category',
        inverse: true,
        data: this.topProducts().map((p) => p.productName),
        axisLabel: { color: this.palette().subtle },
      },
      series: [{
        type: 'bar',
        data: this.topProducts().map((p) => p.unitsSold),
        itemStyle: { color: this.palette().accent, borderRadius: [4, 4, 0, 0] },
      }],
      grid: { left: 90, right: 16, top: 8, bottom: 24 },
      textStyle: { color: this.palette().subtle },
    };
  });

  constructor() {
    // Re-them the charts whenever the theme toggles.
    effect(() => {
      this.themeSvc.theme();
      this.chartTheme.update((v) => v + 1);
    });
    this.refresh();
  }

  refresh(): void {
    this.loading.set(true);
    this.api.summary().subscribe({
      next: (v) => this.summary.set(v),
      complete: () => this.maybeLoading(),
      error: () => this.loading.set(false),
    });
    this.api.daily(this.dailyDays()).subscribe({
      next: (v) => this.daily.set(v),
      complete: () => this.maybeLoading(),
      error: () => this.loading.set(false),
    });
    this.api.last12Months().subscribe({
      next: (v) => this.monthly.set(v),
      complete: () => this.maybeLoading(),
      error: () => this.loading.set(false),
    });
    this.api.topProducts(5).subscribe({
      next: (v) => this.topProducts.set(v),
      complete: () => this.maybeLoading(),
      error: () => this.loading.set(false),
    });
    this.api.lowStock().subscribe({
      next: (v) => this.lowStock.set(v.items),
      complete: () => this.maybeLoading(),
      error: () => this.loading.set(false),
    });
  }

  setDailyDays(days: number): void {
    this.dailyDays.set(days);
    this.api.daily(days).subscribe({ next: (v) => this.daily.set(v) });
  }

  private maybeLoading(): void {
    // Cheap settled flag: every refresh() call clobbers; this only drives the spinner.
    this.loading.set(false);
  }

  private lineChart(x: string[], y: number[]) {
    return {
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: x, axisLabel: { color: this.palette().subtle, rotate: 45 } },
      yAxis: { type: 'value', splitLine: { lineStyle: { color: this.palette().grid } }, axisLabel: { color: this.palette().subtle } },
      grid: { left: 48, right: 16, top: 16, bottom: 48 },
      series: [
        {
          data: y,
          type: 'line',
          smooth: true,
          lineStyle: { color: this.palette().accent, width: 2 },
          itemStyle: { color: this.palette().accent },
          areaStyle: { color: this.palette().accent, opacity: 0.15 },
        },
      ],
      textStyle: { color: this.palette().subtle },
    };
  }
}
