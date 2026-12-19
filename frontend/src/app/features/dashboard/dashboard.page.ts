import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgxEchartsModule, provideEchartsCore } from 'ngx-echarts';
import * as echarts from 'echarts';
import type { EChartsOption } from 'echarts';
import { finalize } from 'rxjs';
import { gsap } from 'gsap';
import { DashboardApi } from '../../core/services/dashboard.api';
import { ThemeService } from '../../core/services/theme.service';
import { ConfigStore } from '../../core/services/config.store';
import { DailyPoint, MonthlyPoint, TodaySummary, TopProduct } from '../../core/models/dashboard';
import { InventoryItemView } from '../../core/models/inventory';
import { MoneyPipe, formatMoney } from '../../shared/pipes/money.pipe';
import { prefersReducedMotion } from '../../shared/motion';
import {
  DaySeriesPoint,
  compactNumber,
  dayKeyInZone,
  dayLabel,
  fillDaily,
  fillMonths,
  monthKeyInZone,
  monthLabel,
  pctChange,
  sparklinePath,
  sumBy,
  withAlpha,
} from './dashboard.data';
import { DeltaBadge } from './dashboard-delta';

type Metric = 'revenue' | 'sales';

/**
 * Tableau de bord — direction / gestion (ADMIN, MANAGER).
 *
 * Every figure is computed from the dashboard endpoints only (today
 * summary, daily/monthly series, all-time top products, low stock):
 *  - missing days/months are zero-filled so a gap reads 0, never skipped;
 *  - deltas compare like-with-like windows: today vs yesterday for the KPI
 *    cards, the displayed N-day window vs the N days before (fetched as
 *    2×N), and 12 months vs the previous 12 (fetched as 24 months);
 *  - charts read their palette from the live CSS tokens and re-theme when
 *    the theme toggles (same mechanism as before);
 *  - GSAP handles entrance stagger, KPI count-up and rank bars, and stays
 *    silent under prefers-reduced-motion.
 */
@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MoneyPipe, NgxEchartsModule, DeltaBadge],
  providers: [provideEchartsCore({ echarts })],
  styles: `
    :host { display: block; }

    /* ── Header ─────────────────────────────────────────────────────── */
    .dash-head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 14px 20px;
    }
    .head-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; }
    .today-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 11px;
      border-radius: var(--radius-pill);
      border: 1px solid var(--color-hairline);
      background: var(--color-surface-1);
      box-shadow: var(--shadow-card);
      color: var(--color-ink-subtle);
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }
    .today-chip svg { color: var(--color-primary); flex: none; }
    .head-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
    .updated {
      font-size: 12px;
      color: var(--color-ink-tertiary);
      font-variant-numeric: tabular-nums;
      margin-right: 2px;
    }
    .icon-btn {
      display: inline-grid;
      place-items: center;
      width: 40px;
      height: 40px;
      padding: 0;
      border-radius: var(--radius-btn);
      border: 1px solid var(--color-hairline);
      background: var(--color-surface-1);
      color: var(--color-ink-muted);
      cursor: pointer;
      transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
    }
    .icon-btn:hover:not(:disabled) {
      border-color: var(--color-primary);
      color: var(--color-primary);
      background: var(--color-surface-2);
    }
    .icon-btn:active:not(:disabled) { transform: scale(0.95); }
    .icon-btn:disabled { cursor: default; opacity: 0.7; }
    .icon-btn.is-spinning svg { animation: dash-spin 0.8s linear infinite; }
    .new-sale { text-decoration: none; }

    /* ── Error banner ───────────────────────────────────────────────── */
    .dash-alert {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 16px;
      padding: 10px 14px;
      border-radius: var(--radius-lg);
      border: 1px solid color-mix(in srgb, var(--color-danger) 35%, transparent);
      background: color-mix(in srgb, var(--color-danger) 8%, var(--color-surface-1));
      color: var(--color-ink);
      font-size: 13px;
    }
    .dash-alert > svg { color: var(--color-danger); flex: none; }
    .dash-alert .icon-action { margin-left: auto; width: 32px; height: 32px; flex: none; }

    /* ── KPI cards ──────────────────────────────────────────────────── */
    .kpi-grid {
      display: grid;
      gap: 12px;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      margin-top: 18px;
    }
    .kpi {
      display: flex;
      flex-direction: column;
      min-width: 0;
      padding: 16px;
    }
    .kpi.card-hover:hover {
      transform: translateY(-2px);
      box-shadow: var(--shadow-card-raised);
    }
    .kpi-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .kpi-label {
      margin: 0;
      padding-top: 3px;
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: var(--color-ink-tertiary);
    }
    .kpi-icon {
      display: inline-grid;
      place-items: center;
      width: 34px;
      height: 34px;
      border-radius: 10px;
      flex: none;
    }
    .kpi-icon--gold { background: var(--color-accent-soft); color: var(--color-primary); }
    .kpi-icon--blue { background: var(--color-primary-soft); color: var(--color-primary); }
    .kpi-icon--warn { background: var(--color-accent-soft); color: var(--color-warning); }
    .kpi-value {
      margin: 10px 0 0;
      font-family: var(--font-display);
      font-size: clamp(21px, 1.65vw, 26px);
      font-weight: 600;
      line-height: 1.15;
      letter-spacing: -0.01em;
      color: var(--color-ink);
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }
    .kpi-unit {
      font-family: var(--font-text);
      font-size: 12.5px;
      font-weight: 600;
      letter-spacing: 0;
      color: var(--color-ink-subtle);
      white-space: nowrap;
    }
    .kpi-sub {
      margin: 4px 0 0;
      font-size: 12px;
      line-height: 1.4;
      color: var(--color-ink-subtle);
    }
    .kpi-foot {
      margin-top: auto;
      padding-top: 12px;
      display: flex;
      align-items: center;
      gap: 6px;
      min-height: 30px;
    }
    .kpi-note { font-size: 11.5px; color: var(--color-ink-tertiary); white-space: nowrap; }
    .spark {
      width: 66px;
      height: 26px;
      margin-left: auto;
      flex: none;
      color: var(--color-primary);
      overflow: visible;
    }
    .kpi-link {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--color-primary);
      text-decoration: none;
    }
    .kpi-link:hover { text-decoration: underline; text-underline-offset: 2px; }

    /* ── Panels ─────────────────────────────────────────────────────── */
    .panel {
      display: flex;
      flex-direction: column;
      min-width: 0;
      padding: 18px 20px;
    }
    .panel-head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px 14px;
    }
    .panel-title {
      margin: 0;
      font-family: var(--font-display);
      font-size: 17px;
      font-weight: 600;
      letter-spacing: -0.01em;
      color: var(--color-ink);
    }
    .panel-sub {
      margin: 2px 0 0;
      font-size: 12.5px;
      color: var(--color-ink-subtle);
    }
    .panel-eyebrow {
      margin: 0;
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: var(--color-ink-tertiary);
    }

    /* Segmented controls (period, metric) */
    .seg {
      display: inline-flex;
      gap: 2px;
      padding: 3px;
      border-radius: 10px;
      background: var(--color-surface-2);
      border: 1px solid var(--color-hairline);
    }
    .seg-btn {
      border: 0;
      background: transparent;
      padding: 4px 11px;
      min-height: 30px;
      border-radius: 7px;
      font-family: var(--font-text);
      font-size: 12.5px;
      font-weight: 600;
      color: var(--color-ink-muted);
      cursor: pointer;
      white-space: nowrap;
      transition: background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
    }
    .seg-btn:hover { color: var(--color-ink); }
    .seg-btn--active {
      background: var(--color-surface-1);
      color: var(--color-primary);
      box-shadow: var(--shadow-card);
    }

    /* Chart summary block */
    .chart-summary {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 10px 14px;
      margin-top: 14px;
    }
    .chart-total {
      margin: 3px 0 0;
      font-family: var(--font-display);
      font-size: clamp(24px, 2.4vw, 32px);
      font-weight: 600;
      line-height: 1.1;
      letter-spacing: -0.01em;
      color: var(--color-ink);
      font-variant-numeric: tabular-nums;
    }
    .summary-line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 8px;
      margin-top: 7px;
    }
    .small-muted { font-size: 12px; color: var(--color-ink-tertiary); }

    /* Chart canvas + overlays */
    .chart-wrap { position: relative; margin-top: 8px; }
    .chart {
      width: 100%;
      height: 300px;
      transition: opacity 0.2s ease;
    }
    .chart.is-loading { opacity: 0.5; }

    .empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 28px 16px;
      text-align: center;
      font-size: 13px;
      color: var(--color-ink-tertiary);
    }
    .empty svg { color: var(--color-ink-tertiary); opacity: 0.85; }
    .empty--chart {
      height: 300px;
      margin-top: 8px;
      border-radius: 10px;
      border: 1px dashed var(--color-hairline-strong);
      background: var(--color-surface-2);
    }
    .empty--success svg { color: var(--color-success); opacity: 1; }

    /* ── Top products ranking ──────────────────────────────────────── */
    .rank-list {
      list-style: none;
      margin: 16px 0 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 15px;
    }
    .rank-row { display: flex; align-items: flex-start; gap: 10px; min-width: 0; }
    .rank-index {
      flex: none;
      display: grid;
      place-items: center;
      width: 24px;
      height: 24px;
      border-radius: 8px;
      background: var(--color-surface-2);
      color: var(--color-ink-subtle);
      font-size: 12px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .rank-index--first { background: var(--color-cta); color: var(--color-on-cta); }
    .rank-main { flex: 1; min-width: 0; }
    .rank-line {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
    }
    .rank-name {
      min-width: 0;
      font-size: 13.5px;
      font-weight: 600;
      color: var(--color-ink);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .rank-rev {
      flex: none;
      font-size: 12px;
      font-weight: 600;
      color: var(--color-ink-subtle);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .rank-meta { display: flex; align-items: center; gap: 8px; margin-top: 6px; }
    .rank-track {
      flex: 1;
      height: 5px;
      border-radius: 999px;
      background: var(--color-surface-3);
      overflow: hidden;
    }
    .rank-fill {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: linear-gradient(90deg, var(--color-primary), var(--color-accent));
      transform-origin: left center;
    }
    .rank-units {
      flex: none;
      min-width: 46px;
      text-align: right;
      font-size: 11.5px;
      color: var(--color-ink-tertiary);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    /* ── Low stock ──────────────────────────────────────────────────── */
    .count-chip {
      display: inline-grid;
      place-items: center;
      min-width: 28px;
      height: 26px;
      padding: 0 9px;
      border-radius: var(--radius-pill);
      background: var(--color-surface-2);
      color: var(--color-ink-subtle);
      font-size: 12.5px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .count-chip--alert {
      background: color-mix(in srgb, var(--color-warning) 16%, transparent);
      color: var(--color-warning);
    }
    .low-list {
      list-style: none;
      margin: 12px 0 0;
      padding: 0;
      display: flex;
      flex-direction: column;
    }
    .low-row {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 9px 0;
      border-bottom: 1px solid var(--color-hairline);
      min-width: 0;
    }
    .low-row:last-child { border-bottom: 0; padding-bottom: 4px; }
    .low-dot {
      flex: none;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--color-warning);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-warning) 16%, transparent);
    }
    .low-dot--out {
      background: var(--color-danger);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-danger) 16%, transparent);
    }
    .low-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
    .low-name {
      font-size: 13px;
      font-weight: 600;
      color: var(--color-ink);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .low-meta {
      font-size: 11.5px;
      color: var(--color-ink-tertiary);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .low-row .status-badge {
      flex: none;
      padding: 2px 8px;
      font-size: 11.5px;
      white-space: nowrap;
    }
    .panel-link {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      margin-top: 12px;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--color-primary);
      text-decoration: none;
    }
    .panel-link:hover { text-decoration: underline; text-underline-offset: 2px; }
    .panel-link svg { transition: transform 0.15s ease; }
    .panel-link:hover svg { transform: translateX(2px); }

    /* ── Skeleton loading ──────────────────────────────────────────── */
    .sk {
      display: block;
      border-radius: 6px;
      background: linear-gradient(
        90deg,
        var(--color-surface-2) 25%,
        var(--color-surface-3) 50%,
        var(--color-surface-2) 75%
      );
      background-size: 200% 100%;
      animation: dash-shimmer 1.3s ease-in-out infinite;
    }
    .sk-label { width: 48%; height: 10px; }
    .sk-value { width: 68%; height: 26px; margin-top: 14px; }
    .sk-line { width: 86%; height: 10px; margin-top: 12px; }
    .sk-title { width: 34%; height: 15px; }
    .sk-chart { width: 100%; height: 230px; margin-top: 18px; }
    .skeleton { pointer-events: none; }

    @keyframes dash-spin { to { transform: rotate(360deg); } }
    @keyframes dash-shimmer {
      0% { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }

    /* 900–1279px: 6-track grid — three KPIs on the first row (2/6 each),
       the last two split the second row evenly (3/6 each). */
    @media (min-width: 900px) and (max-width: 1279px) {
      .kpi-grid { grid-template-columns: repeat(6, minmax(0, 1fr)); }
      .kpi-grid > .kpi { grid-column: span 2; }
      .kpi-grid > .kpi:nth-child(n + 4) { grid-column: span 3; }
    }
    @media (max-width: 899px) {
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .kpi-grid > .kpi:last-child { grid-column: span 2; }
    }
    @media (max-width: 579px) {
      .kpi-grid { grid-template-columns: minmax(0, 1fr); }
      .kpi-grid > .kpi:last-child { grid-column: auto; }
      .panel { padding: 16px; }
      .chart { height: 240px; }
      .empty--chart { height: 240px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .sk, .icon-btn.is-spinning svg { animation: none; }
      .chart, .kpi, .seg-btn, .icon-btn, .panel-link svg { transition: none; }
      .kpi.card-hover:hover { transform: none; }
    }
  `,
  template: `
    <header class="dash-head">
      <div class="min-w-0">
        <div class="head-meta">
          <span class="type-eyebrow text-primary">Vue d'ensemble</span>
          <span class="today-chip">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <path d="M16 2v4M8 2v4M3 10h18" />
            </svg>
            {{ todayLabel() }}
          </span>
        </div>
        <h1 class="type-display m-0 mt-1 text-[28px] text-ink">Tableau de bord</h1>
        <p class="m-0 mt-1 text-sm text-ink-subtle">
          Chiffre d'affaires encaissé et activité du jour, ventes annulées exclues.
        </p>
      </div>
      <div class="head-actions">
        <span class="updated" aria-live="polite">{{ updatedLabel() }}</span>
        <button
          type="button"
          class="icon-btn"
          [class.is-spinning]="loading()"
          [disabled]="loading()"
          [attr.aria-label]="'Actualiser le tableau de bord'"
          title="Actualiser"
          (click)="refresh()">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <path d="M21 3v6h-6" />
          </svg>
        </button>
        <a class="btn-primary new-sale" routerLink="/pos">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Nouvelle vente
        </a>
      </div>
    </header>

    @if (failed()) {
      <div class="dash-alert" role="alert">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
          <path d="M12 9v4M12 17h.01" />
        </svg>
        <span>Certaines données n'ont pas pu être chargées.</span>
        <button type="button" class="icon-action icon-action--danger" (click)="refresh()"
                data-tip="Réessayer" aria-label="Réessayer">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
            <path d="M3 3v5h5" />
          </svg>
        </button>
      </div>
    }

    @if (!ready()) {
      <div aria-hidden="true">
        <div class="kpi-grid">
          @for (i of skeletonCards; track i) {
            <div class="card kpi skeleton">
              <span class="sk sk-label"></span>
              <span class="sk sk-value"></span>
              <span class="sk sk-line"></span>
            </div>
          }
        </div>
        <div class="mt-4 grid gap-4 lg:grid-cols-3">
          <div class="card panel skeleton lg:col-span-2">
            <span class="sk sk-title"></span>
            <span class="sk sk-chart"></span>
          </div>
          <div class="card panel skeleton">
            <span class="sk sk-title"></span>
            <span class="sk sk-chart"></span>
          </div>
        </div>
      </div>
      <span class="sr-only" role="status">Chargement du tableau de bord…</span>
    } @else {
      <section class="kpi-grid" aria-label="Indicateurs du jour">
        <article class="card card-hover kpi" data-reveal>
          <div class="kpi-head">
            <p class="kpi-label">CA aujourd'hui</p>
            <span class="kpi-icon kpi-icon--gold" aria-hidden="true">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 17l6-6 4 4 8-8" />
                <path d="M14 7h7v7" />
              </svg>
            </span>
          </div>
          <p class="kpi-value" data-kpi="revenue">{{ summary()?.revenueToday | appMoney }}</p>
          <p class="kpi-sub">dont {{ summary()?.discountsToday | appMoney }} de remises</p>
          <div class="kpi-foot">
            <app-delta-badge [delta]="revenueDelta()" />
            <span class="kpi-note">vs hier</span>
            @if (hasSpark(sparkRevenue())) {
              <svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
                <path [attr.d]="sparklinePath(sparkRevenue())" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
              </svg>
            }
          </div>
        </article>

        <article class="card card-hover kpi" data-reveal>
          <div class="kpi-head">
            <p class="kpi-label">Ventes du jour</p>
            <span class="kpi-icon kpi-icon--blue" aria-hidden="true">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                <path d="M3 6h18" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
            </span>
          </div>
          <p class="kpi-value" data-kpi="sales">{{ summary()?.completedSalesToday ?? 0 }}</p>
          <p class="kpi-sub">
            {{ summary()?.cancelledSalesToday ?? 0 }} annulée(s) aujourd'hui
          </p>
          <div class="kpi-foot">
            <app-delta-badge [delta]="salesDelta()" />
            <span class="kpi-note">vs hier</span>
            @if (hasSpark(sparkSales())) {
              <svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
                <path [attr.d]="sparklinePath(sparkSales())" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
              </svg>
            }
          </div>
        </article>

        <article class="card card-hover kpi" data-reveal>
          <div class="kpi-head">
            <p class="kpi-label">Panier moyen</p>
            <span class="kpi-icon kpi-icon--blue" aria-hidden="true">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82Z" />
                <circle cx="7" cy="7" r="1.5" />
              </svg>
            </span>
          </div>
          <p class="kpi-value" data-kpi="ticket">{{ summary()?.averageTicket | appMoney }}</p>
          <p class="kpi-sub">par vente terminée aujourd'hui</p>
          <div class="kpi-foot">
            <app-delta-badge [delta]="ticketDelta()" />
            <span class="kpi-note">vs hier</span>
            @if (hasSpark(sparkTicket())) {
              <svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
                <path [attr.d]="sparklinePath(sparkTicket())" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
              </svg>
            }
          </div>
        </article>

        <article class="card card-hover kpi" data-reveal>
          <div class="kpi-head">
            <p class="kpi-label">Remises du jour</p>
            <span class="kpi-icon kpi-icon--gold" aria-hidden="true">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M19 5 5 19" />
                <circle cx="6.5" cy="6.5" r="2.5" />
                <circle cx="17.5" cy="17.5" r="2.5" />
              </svg>
            </span>
          </div>
          <p class="kpi-value" data-kpi="discounts">{{ summary()?.discountsToday | appMoney }}</p>
          <p class="kpi-sub">{{ discountShareLabel() }}</p>
          <div class="kpi-foot">
            <app-delta-badge [delta]="discountsDelta()" />
            <span class="kpi-note">vs hier</span>
            @if (hasSpark(sparkDiscounts())) {
              <svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
                <path [attr.d]="sparklinePath(sparkDiscounts())" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
              </svg>
            }
          </div>
        </article>

        <article class="card card-hover kpi" data-reveal>
          <div class="kpi-head">
            <p class="kpi-label">Stock faible</p>
            <span class="kpi-icon kpi-icon--warn" aria-hidden="true">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                <path d="M12 9v4M12 17h.01" />
              </svg>
            </span>
          </div>
          <p class="kpi-value">{{ lowStockTotal() }} <span class="kpi-unit">variante{{ lowStockTotal() > 1 ? 's' : '' }}</span></p>
          <p class="kpi-sub">
            @if (ruptureCount() > 0) {
              dont {{ ruptureCount() }} en rupture
            } @else {
              seuil d'alerte : {{ threshold() }} unité(s)
            }
          </p>
          <div class="kpi-foot">
            <a class="kpi-link" routerLink="/products">
              Voir le catalogue
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </a>
          </div>
        </article>
      </section>

      <div class="mt-4 grid gap-4 lg:grid-cols-3">
        <section class="card panel lg:col-span-2" data-reveal aria-labelledby="dash-daily-title">
          <div class="panel-head">
            <div>
              <h2 class="panel-title" id="dash-daily-title">Évolution des ventes</h2>
              <p class="panel-sub">Par jour, sur {{ dailyWindowDays() }} jours</p>
            </div>
            <div class="seg" role="group" aria-label="Période affichée">
              @for (opt of periodOptions; track opt) {
                <button
                  type="button"
                  class="seg-btn"
                  [class.seg-btn--active]="days() === opt"
                  [attr.aria-pressed]="days() === opt"
                  (click)="setDays(opt)">{{ opt }} j</button>
              }
            </div>
          </div>

          <div class="chart-summary">
            <div class="min-w-0">
              <p class="panel-eyebrow">{{ metric() === 'revenue' ? 'Total encaissé' : 'Ventes réalisées' }}</p>
              <p class="chart-total">
                @if (metric() === 'revenue') {
                  {{ dailyTotal() | appMoney }}
                } @else {
                  {{ dailyTotal() }} {{ dailyTotal() > 1 ? 'ventes' : 'vente' }}
                }
              </p>
              <div class="summary-line">
                <app-delta-badge [delta]="dailyDelta()" />
                <span class="small-muted">
                  {{ dailyDelta() === null ? 'pas de période de comparaison' : 'vs les ' + dailyWindowDays() + ' jours précédents' }}
                </span>
              </div>
            </div>
            <div class="seg" role="group" aria-label="Indicateur affiché">
              <button type="button" class="seg-btn" [class.seg-btn--active]="metric() === 'revenue'" [attr.aria-pressed]="metric() === 'revenue'" (click)="setMetric('revenue')">CA</button>
              <button type="button" class="seg-btn" [class.seg-btn--active]="metric() === 'sales'" [attr.aria-pressed]="metric() === 'sales'" (click)="setMetric('sales')">Ventes</button>
            </div>
          </div>

          @if (hasDailyData()) {
            <div class="chart-wrap">
              <div
                echarts
                [options]="dailyOption()"
                class="chart"
                [class.is-loading]="loading()"
                role="img"
                [attr.aria-label]="dailyChartLabel()"></div>
            </div>
          } @else {
            <div class="empty empty--chart">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 3v18h18" />
                <path d="M7 15v3M12 11v7M17 7v11" />
              </svg>
              <span>Aucune vente enregistrée sur cette période.</span>
            </div>
          }
        </section>

        <section class="card panel" data-reveal aria-labelledby="dash-top-title">
          <div class="panel-head">
            <div>
              <h2 class="panel-title" id="dash-top-title">Meilleurs produits</h2>
              <p class="panel-sub">Par unités vendues, toutes périodes</p>
            </div>
          </div>
          @if (topProducts().length) {
            <ol class="rank-list">
              @for (p of topProducts(); track p.productName; let i = $index) {
                <li class="rank-row">
                  <span class="rank-index" [class.rank-index--first]="i === 0">{{ i + 1 }}</span>
                  <div class="rank-main">
                    <div class="rank-line">
                      <span class="rank-name" [title]="p.productName">{{ p.productName }}</span>
                      <span class="rank-rev">{{ p.revenue | appMoney }}</span>
                    </div>
                    <div class="rank-meta">
                      <span class="rank-track">
                        <span class="rank-fill" data-rank-bar [style.width.%]="rankWidth(p)"></span>
                      </span>
                      <span class="rank-units">{{ p.unitsSold }} u.</span>
                    </div>
                  </div>
                </li>
              }
            </ol>
          } @else {
            <div class="empty">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                <path d="M3 6h18" />
              </svg>
              <span>Les produits vendus apparaîtront ici.</span>
            </div>
          }
        </section>
      </div>

      <div class="mt-4 grid gap-4 lg:grid-cols-3">
        <section class="card panel lg:col-span-2" data-reveal aria-labelledby="dash-monthly-title">
          <div class="panel-head">
            <div>
              <h2 class="panel-title" id="dash-monthly-title">Rythme annuel</h2>
              <p class="panel-sub">Chiffre d'affaires des 12 derniers mois</p>
            </div>
          </div>

          <div class="chart-summary">
            <div class="min-w-0">
              <p class="panel-eyebrow">Total sur 12 mois</p>
              <p class="chart-total">{{ monthlyTotal() | appMoney }}</p>
              <div class="summary-line">
                <app-delta-badge [delta]="monthlyDelta()" />
                <span class="small-muted">
                  {{ monthlyDelta() === null ? 'pas de période de comparaison' : 'vs les 12 mois précédents' }}
                </span>
              </div>
            </div>
          </div>

          @if (hasMonthlyData()) {
            <div class="chart-wrap">
              <div
                echarts
                [options]="monthlyOption()"
                class="chart"
                [class.is-loading]="loading()"
                role="img"
                [attr.aria-label]="monthlyChartLabel"></div>
            </div>
          } @else {
            <div class="empty empty--chart">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 3v18h18" />
                <path d="M8 17V9M13 17v-5M18 17V5" />
              </svg>
              <span>Aucun chiffre d'affaires sur les 12 derniers mois.</span>
            </div>
          }
        </section>

        <section class="card panel" data-reveal aria-labelledby="dash-low-title">
          <div class="panel-head">
            <div>
              <h2 class="panel-title" id="dash-low-title">Stock faible</h2>
              <p class="panel-sub">Seuil d'alerte : {{ threshold() }} unité(s) ou moins</p>
            </div>
            <span class="count-chip" [class.count-chip--alert]="lowStockTotal() > 0">{{ lowStockTotal() }}</span>
          </div>

          @if (lowStockTotal() > 0) {
            <ul class="low-list">
              @for (item of lowStockTop(); track item.variantId) {
                <li class="low-row">
                  <span class="low-dot" [class.low-dot--out]="item.stockQuantity <= 0" aria-hidden="true"></span>
                  <div class="low-main">
                    <span class="low-name" [title]="item.productName">{{ item.productName }}</span>
                    <span class="low-meta" [title]="item.reference + ' · ' + item.colorName + ' · ' + item.sizeLabel">
                      {{ item.reference }} · {{ item.colorName }} · {{ item.sizeLabel }}
                    </span>
                  </div>
                  <span
                    class="status-badge"
                    [class.status-badge--danger]="item.stockQuantity <= 0"
                    [class.status-badge--warn]="item.stockQuantity > 0">
                    {{ item.stockQuantity }} en stock
                  </span>
                </li>
              }
            </ul>
            @if (lowStockTotal() > lowStockTop().length) {
              <p class="small-muted mt-2 mb-0">+ {{ lowStockTotal() - lowStockTop().length }} autre(s) variante(s) sous le seuil</p>
            }
            <a class="panel-link" routerLink="/products">
              Ouvrir le catalogue
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </a>
          } @else {
            <div class="empty empty--success">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <path d="m9 12 2 2 4-4" />
              </svg>
              <span>Tout le stock est au-dessus du seuil d'alerte.</span>
            </div>
          }
        </section>
      </div>
    }
  `,
})
export class DashboardPage {
  private readonly api = inject(DashboardApi);
  private readonly themeSvc = inject(ThemeService);
  private readonly configStore = inject(ConfigStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly periodOptions = [7, 14, 30] as const;
  readonly skeletonCards = [1, 2, 3, 4, 5];
  protected readonly sparklinePath = sparklinePath;

  readonly days = signal<number>(14);
  readonly metric = signal<Metric>('revenue');

  readonly summary = signal<TodaySummary | null>(null);
  readonly dailyRaw = signal<{ days: number; points: DailyPoint[] } | null>(null);
  readonly monthly = signal<MonthlyPoint[]>([]);
  readonly topProducts = signal<TopProduct[]>([]);
  readonly lowStock = signal<InventoryItemView[]>([]);
  readonly lowStockTotal = signal(0);

  readonly active = signal(0);
  readonly loading = computed(() => this.active() > 0);
  readonly ready = signal(false);
  readonly failed = signal(false);
  readonly lastUpdated = signal<Date | null>(null);

  private initialPending = 0;
  private dailySeq = 0;
  private hasRevealed = false;

  /** Chart colors read from the live theme tokens; recomputed on theme switch. */
  private readonly chartTheme = signal(0);
  private readonly palette = computed(() => {
    this.chartTheme();
    const s = getComputedStyle(document.documentElement);
    const v = (name: string) => s.getPropertyValue(name).trim();
    return {
      ink: v('--color-ink'),
      subtle: v('--color-ink-subtle'),
      tertiary: v('--color-ink-tertiary'),
      grid: v('--color-hairline'),
      accent: v('--color-primary'),
      gold: v('--color-gold'),
      surface: v('--color-surface-1'),
    };
  });

  private readonly currency = computed(() => this.configStore.current()?.currency ?? 'EUR');

  private safeZone(tz: string | null | undefined): string | undefined {
    if (!tz) return undefined;
    try {
      new Intl.DateTimeFormat('fr-FR', { timeZone: tz });
      return tz;
    } catch {
      return undefined;
    }
  }

  /** Store timezone (from today summary, then store config). */
  readonly timeZone = computed(
    () => this.safeZone(this.summary()?.timeZone) ?? this.safeZone(this.configStore.current()?.timeZone),
  );

  readonly todayLabel = computed(() => {
    const tz = this.timeZone();
    const now = new Date();
    try {
      return new Intl.DateTimeFormat('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: tz,
      }).format(now);
    } catch {
      return new Intl.DateTimeFormat('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(now);
    }
  });

  readonly updatedLabel = computed(() => {
    const at = this.lastUpdated();
    if (!at) return '';
    try {
      const time = new Intl.DateTimeFormat('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: this.timeZone(),
      }).format(at);
      return `Mis à jour à ${time}`;
    } catch {
      return `Mis à jour à ${new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(at)}`;
    }
  });

  private readonly endDay = computed(() => dayKeyInZone(new Date(), this.timeZone()));
  private readonly currentMonth = computed(() => monthKeyInZone(new Date(), this.timeZone()));

  /** Zero-filled 2×window daily series ending today (store timezone). */
  readonly dailySeries = computed<DaySeriesPoint[]>(() => {
    const raw = this.dailyRaw();
    if (!raw) return [];
    return fillDaily(raw.points, this.endDay(), raw.days * 2);
  });

  readonly dailyWindowDays = computed(() => this.dailyRaw()?.days ?? this.days());

  readonly dailyCurrent = computed<DaySeriesPoint[]>(() => {
    const series = this.dailySeries();
    const n = this.dailyWindowDays();
    return series.slice(Math.max(0, series.length - n));
  });

  readonly dailyPrevious = computed<DaySeriesPoint[]>(() => {
    const series = this.dailySeries();
    const n = this.dailyWindowDays();
    return series.slice(0, Math.max(0, series.length - n));
  });

  readonly hasDailyData = computed(() =>
    this.dailyCurrent().some((d) => d.sales > 0 || d.revenue > 0),
  );

  private readonly metricPick = (d: DaySeriesPoint, metric: Metric) =>
    metric === 'revenue' ? d.revenue : d.sales;

  readonly dailyTotal = computed(() => {
    const metric = this.metric();
    return sumBy(this.dailyCurrent(), (d) => this.metricPick(d, metric));
  });

  readonly dailyPrevTotal = computed(() => {
    const metric = this.metric();
    return sumBy(this.dailyPrevious(), (d) => this.metricPick(d, metric));
  });

  readonly dailyDelta = computed(() => pctChange(this.dailyTotal(), this.dailyPrevTotal()));

  /** Zero-filled 24-month series ending this month (store timezone). */
  readonly monthlySeries = computed(() => fillMonths(this.monthly(), this.currentMonth(), 24));
  readonly monthlyCurrent = computed(() => this.monthlySeries().slice(-12));
  readonly monthlyPrevious = computed(() => this.monthlySeries().slice(0, 12));
  readonly monthlyTotal = computed(() => sumBy(this.monthlyCurrent(), (m) => m.revenue));
  readonly monthlyPrevTotal = computed(() => sumBy(this.monthlyPrevious(), (m) => m.revenue));
  readonly monthlyDelta = computed(() => pctChange(this.monthlyTotal(), this.monthlyPrevTotal()));
  readonly hasMonthlyData = computed(() => this.monthlyCurrent().some((m) => m.revenue > 0));

  /** Yesterday's zero-filled bucket — the KPI comparison base. */
  readonly yesterday = computed<DaySeriesPoint | null>(() => {
    const series = this.dailySeries();
    return series.length >= 2 ? series[series.length - 2] : null;
  });

  /** Today vs yesterday: no-data days read as neutral "—", never "0 %". */
  private dayOverDay(current: number, previous: number): number | null {
    if (current === 0 && previous === 0) return null;
    return pctChange(current, previous);
  }

  readonly revenueDelta = computed(() => {
    const s = this.summary();
    const y = this.yesterday();
    if (!s || !y) return null;
    return this.dayOverDay(Number(s.revenueToday) || 0, y.revenue);
  });

  readonly salesDelta = computed(() => {
    const s = this.summary();
    const y = this.yesterday();
    if (!s || !y) return null;
    return this.dayOverDay(Number(s.completedSalesToday) || 0, y.sales);
  });

  readonly ticketDelta = computed(() => {
    const s = this.summary();
    const y = this.yesterday();
    if (!s || !y) return null;
    const prevTicket = y.sales > 0 ? y.revenue / y.sales : 0;
    return this.dayOverDay(Number(s.averageTicket) || 0, prevTicket);
  });

  readonly discountsDelta = computed(() => {
    const s = this.summary();
    const y = this.yesterday();
    if (!s || !y) return null;
    return this.dayOverDay(Number(s.discountsToday) || 0, y.discounts);
  });

  readonly discountShareLabel = computed(() => {
    const s = this.summary();
    const revenue = Number(s?.revenueToday) || 0;
    const discounts = Number(s?.discountsToday) || 0;
    const pct = revenue > 0 ? (discounts / revenue) * 100 : 0;
    const formatted = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(pct);
    return `${formatted} % du CA du jour`;
  });

  private readonly last7 = computed(() => this.dailySeries().slice(-7));
  readonly sparkRevenue = computed(() => this.last7().map((d) => d.revenue));
  readonly sparkSales = computed(() => this.last7().map((d) => d.sales));
  readonly sparkTicket = computed(() =>
    this.last7().map((d) => (d.sales > 0 ? d.revenue / d.sales : 0)),
  );
  readonly sparkDiscounts = computed(() => this.last7().map((d) => d.discounts));

  /** A flat zero series would render as a stray dash — hide it instead. */
  hasSpark(values: number[]): boolean {
    return values.some((v) => v > 0);
  }

  readonly threshold = computed(() => {
    const t = this.configStore.current()?.lowStockThreshold;
    return typeof t === 'number' && t > 0 ? t : 3;
  });

  readonly lowStockSorted = computed(() =>
    [...this.lowStock()].sort(
      (a, b) => a.stockQuantity - b.stockQuantity || a.productName.localeCompare(b.productName, 'fr'),
    ),
  );

  readonly lowStockTop = computed(() => this.lowStockSorted().slice(0, 6));
  readonly ruptureCount = computed(() => this.lowStock().filter((i) => i.stockQuantity <= 0).length);

  private readonly maxUnits = computed(() =>
    Math.max(1, ...this.topProducts().map((p) => Number(p.unitsSold) || 0)),
  );

  rankWidth(product: TopProduct): number {
    const ratio = (Number(product.unitsSold) || 0) / this.maxUnits();
    return Math.max(6, Math.round(ratio * 100));
  }

  // ── Chart options ───────────────────────────────────────────────────

  readonly dailyChartLabel = computed(
    () =>
      `Graphique : ${this.metric() === 'revenue' ? "chiffre d'affaires" : 'ventes'} par jour sur ${this.dailyWindowDays()} jours`,
  );

  readonly monthlyChartLabel = "Graphique : chiffre d'affaires par mois sur les 12 derniers mois";

  readonly dailyOption = computed<EChartsOption>(() => {
    const p = this.palette();
    const currency = this.currency();
    const metric = this.metric();
    const points = this.dailyCurrent();
    const values = points.map((d) => this.metricPick(d, metric));
    const labels = points.map((d) => dayLabel(d.day));
    const countFmt = new Intl.NumberFormat('fr-FR');
    const salesText = (n: number) => `${countFmt.format(n)} vente${n > 1 ? 's' : ''}`;

    return {
      animationDuration: 600,
      animationEasing: 'cubicOut',
      grid: { left: 6, right: 24, top: 14, bottom: 2, containLabel: true },
      tooltip: {
        trigger: 'axis',
        confine: true,
        backgroundColor: p.surface,
        borderColor: p.grid,
        borderWidth: 1,
        padding: [8, 12],
        textStyle: {
          color: p.ink,
          fontFamily: '"Proxima Nova", "Figtree", "Helvetica Neue", Arial, sans-serif',
          fontSize: 12,
        },
        axisPointer: {
          type: 'line',
          lineStyle: { color: p.tertiary, width: 1, type: 'dashed' },
        },
        extraCssText: 'border-radius: 10px; box-shadow: var(--shadow-float);',
        formatter: (params: unknown) => {
          const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex?: number }>;
          const idx = Number(list[0]?.dataIndex ?? 0);
          const d = points[idx];
          if (!d) return '';
          const title = dayLabel(d.day);
          const headline =
            metric === 'revenue'
              ? formatMoney(d.revenue, currency)
              : salesText(Number(d.sales) || 0);
          const secondary =
            metric === 'revenue'
              ? `${salesText(Number(d.sales) || 0)}`
              : formatMoney(d.revenue, currency);
          return (
            `<div style="min-width:132px">` +
            `<div style="color:${p.ink};font-weight:700;margin-bottom:3px">${title}</div>` +
            `<div style="display:flex;justify-content:space-between;gap:16px;color:${p.subtle}">` +
            `<span>${metric === 'revenue' ? "Chiffre d'affaires" : 'Ventes'}</span>` +
            `<strong style="color:${p.ink};font-variant-numeric:tabular-nums">${headline}</strong>` +
            `</div>` +
            `<div style="margin-top:1px;color:${p.tertiary};font-size:11.5px">${secondary}</div>` +
            `</div>`
          );
        },
      },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: labels,
        axisLine: { lineStyle: { color: p.grid } },
        axisTick: { show: false },
        axisLabel: { color: p.subtle, fontSize: 11, margin: 12, hideOverlap: true },
      },
      yAxis: {
        type: 'value',
        splitNumber: 4,
        minInterval: metric === 'sales' ? 1 : 0,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: p.subtle,
          fontSize: 11,
          formatter: (value: number) =>
            metric === 'revenue' ? compactNumber(value) : countFmt.format(value),
        },
        splitLine: { lineStyle: { color: p.grid, type: 'dashed' } },
      },
      series: [
        {
          name: 'value',
          type: 'line',
          smooth: 0.32,
          showSymbol: false,
          symbol: 'circle',
          symbolSize: 8,
          data: values,
          lineStyle: {
            color: p.accent,
            width: 2.6,
            cap: 'round',
            shadowColor: withAlpha(p.accent, 0.28),
            shadowBlur: 10,
            shadowOffsetY: 4,
          },
          itemStyle: { color: p.accent, borderColor: p.surface, borderWidth: 2 },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: withAlpha(p.accent, 0.3) },
              { offset: 0.65, color: withAlpha(p.accent, 0.08) },
              { offset: 1, color: withAlpha(p.accent, 0) },
            ]),
          },
          emphasis: { focus: 'series', scale: 1.3 },
        },
      ],
    };
  });

  readonly monthlyOption = computed<EChartsOption>(() => {
    const p = this.palette();
    const currency = this.currency();
    const months = this.monthlyCurrent();
    const labels = months.map((m) => monthLabel(m.month));
    const countFmt = new Intl.NumberFormat('fr-FR');

    return {
      animationDuration: 650,
      animationEasing: 'cubicOut',
      animationDelay: (idx: number) => idx * 26,
      grid: { left: 6, right: 10, top: 14, bottom: 2, containLabel: true },
      tooltip: {
        trigger: 'axis',
        confine: true,
        axisPointer: { type: 'shadow', shadowStyle: { color: withAlpha(p.accent, 0.08) } },
        backgroundColor: p.surface,
        borderColor: p.grid,
        borderWidth: 1,
        padding: [8, 12],
        textStyle: {
          color: p.ink,
          fontFamily: '"Proxima Nova", "Figtree", "Helvetica Neue", Arial, sans-serif',
          fontSize: 12,
        },
        extraCssText: 'border-radius: 10px; box-shadow: var(--shadow-float);',
        formatter: (params: unknown) => {
          const list = (Array.isArray(params) ? params : [params]) as Array<{ dataIndex?: number }>;
          const idx = Number(list[0]?.dataIndex ?? 0);
          const m = months[idx];
          if (!m) return '';
          const title = monthLabel(m.month);
          return (
            `<div style="min-width:120px">` +
            `<div style="color:${p.ink};font-weight:700;margin-bottom:3px">${title}</div>` +
            `<div style="display:flex;justify-content:space-between;gap:16px;color:${p.subtle}">` +
            `<span>Chiffre d'affaires</span>` +
            `<strong style="color:${p.ink};font-variant-numeric:tabular-nums">${formatMoney(m.revenue, currency)}</strong>` +
            `</div>` +
            `<div style="margin-top:1px;color:${p.tertiary};font-size:11.5px">${countFmt.format(m.sales)} vente${m.sales > 1 ? 's' : ''}</div>` +
            `</div>`
          );
        },
      },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: p.grid } },
        axisTick: { show: false },
        axisLabel: { color: p.subtle, fontSize: 11, margin: 12, hideOverlap: true },
      },
      yAxis: {
        type: 'value',
        splitNumber: 4,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: p.subtle,
          fontSize: 11,
          formatter: (value: number) => compactNumber(value),
        },
        splitLine: { lineStyle: { color: p.grid, type: 'dashed' } },
      },
      series: [
        {
          name: 'revenue',
          type: 'bar',
          barMaxWidth: 34,
          data: months.map((m, i) => ({
            value: m.revenue,
            itemStyle: {
              color:
                i === months.length - 1
                  ? p.gold
                  : new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                      { offset: 0, color: withAlpha(p.accent, 0.82) },
                      { offset: 1, color: withAlpha(p.accent, 0.34) },
                    ]),
              borderRadius: [6, 6, 2, 2],
            },
          })),
        },
      ],
    };
  });

  constructor() {
    // Re-them the charts whenever the theme toggles.
    effect(() => {
      this.themeSvc.theme();
      this.chartTheme.update((v) => v + 1);
    });

    this.loadAll(true);

    // Entrance: stagger the cards once the first data batch has landed.
    afterRenderEffect((onCleanup) => {
      if (!this.ready() || this.hasRevealed) return;
      this.hasRevealed = true;
      const root = this.host.nativeElement;
      const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
      if (!panels.length || prefersReducedMotion()) return;
      const anim = gsap.fromTo(
        panels,
        { autoAlpha: 0, y: 16 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.45,
          ease: 'power2.out',
          stagger: 0.06,
          clearProps: 'transform,opacity,visibility',
        },
      );
      onCleanup(() => anim.kill());
    });

    // KPI count-up from 0 on each fresh summary (skipped when motion is reduced).
    afterRenderEffect((onCleanup) => {
      if (!this.ready()) return;
      const s = this.summary();
      if (!s || prefersReducedMotion()) return;
      const currency = this.currency();
      const root = this.host.nativeElement;
      const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-kpi]'));
      if (!nodes.length) return;
      const intFmt = new Intl.NumberFormat('fr-FR');
      const targets: Record<string, { value: number; text: (v: number) => string }> = {
        revenue: { value: Number(s.revenueToday) || 0, text: (v) => formatMoney(v, currency) },
        sales: { value: Number(s.completedSalesToday) || 0, text: (v) => intFmt.format(Math.round(v)) },
        ticket: { value: Number(s.averageTicket) || 0, text: (v) => formatMoney(v, currency) },
        discounts: { value: Number(s.discountsToday) || 0, text: (v) => formatMoney(v, currency) },
      };
      const tweens: gsap.core.Tween[] = [];
      for (const node of nodes) {
        const key = node.dataset['kpi'];
        const target = key ? targets[key] : undefined;
        if (!target) continue;
        const proxy = { value: 0 };
        node.textContent = target.text(0);
        tweens.push(
          gsap.to(proxy, {
            value: target.value,
            duration: 0.8,
            ease: 'power2.out',
            onUpdate: () => {
              node.textContent = target.text(proxy.value);
            },
            onComplete: () => {
              node.textContent = target.text(target.value);
            },
          }),
        );
      }
      onCleanup(() => tweens.forEach((t) => t.kill()));
    });

    // Top-product bars grow from the left when the ranking renders/updates.
    afterRenderEffect((onCleanup) => {
      if (!this.ready()) return;
      const rows = this.topProducts();
      if (!rows.length || prefersReducedMotion()) return;
      const bars = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('[data-rank-bar]'));
      if (!bars.length) return;
      const tween = gsap.fromTo(
        bars,
        { scaleX: 0 },
        { scaleX: 1, duration: 0.6, ease: 'power2.out', stagger: 0.07, clearProps: 'transform' },
      );
      onCleanup(() => tween.kill());
    });
  }

  // ── Loading ─────────────────────────────────────────────────────────

  refresh(): void {
    this.loadAll(false);
  }

  private loadAll(initial: boolean): void {
    if (initial) this.initialPending = 5;
    this.failed.set(false);
    this.fetchSummary(initial);
    this.fetchDaily(initial, this.days());
    this.fetchMonthly(initial);
    this.fetchTopProducts(initial);
    this.fetchLowStock(initial);
  }

  private start(): void {
    this.active.update((n) => n + 1);
  }

  private stopLoading(): void {
    this.active.update((n) => Math.max(0, n - 1));
  }

  private done(initial: boolean, ok: boolean): void {
    if (ok) {
      this.lastUpdated.set(new Date());
    } else {
      this.failed.set(true);
    }
    if (initial) {
      this.initialPending = Math.max(0, this.initialPending - 1);
      if (this.initialPending === 0) this.ready.set(true);
    }
  }

  private fetchSummary(initial: boolean): void {
    this.start();
    this.api
      .summary()
      .pipe(finalize(() => this.stopLoading()))
      .subscribe({
        next: (v) => {
          this.summary.set(v);
          this.done(initial, true);
        },
        error: () => this.done(initial, false),
      });
  }

  private fetchDaily(initial: boolean, days: number): void {
    const seq = ++this.dailySeq;
    this.start();
    this.api
      .daily(days * 2)
      .pipe(finalize(() => this.stopLoading()))
      .subscribe({
        next: (v) => {
          if (seq === this.dailySeq) {
            this.dailyRaw.set({ days, points: v });
          }
          this.done(initial, true);
        },
        error: () => this.done(initial, false),
      });
  }

  private fetchMonthly(initial: boolean): void {
    this.start();
    this.api
      .monthly(24)
      .pipe(finalize(() => this.stopLoading()))
      .subscribe({
        next: (v) => {
          this.monthly.set(v);
          this.done(initial, true);
        },
        error: () => this.done(initial, false),
      });
  }

  private fetchTopProducts(initial: boolean): void {
    this.start();
    this.api
      .topProducts(5)
      .pipe(finalize(() => this.stopLoading()))
      .subscribe({
        next: (v) => {
          this.topProducts.set(v);
          this.done(initial, true);
        },
        error: () => this.done(initial, false),
      });
  }

  private fetchLowStock(initial: boolean): void {
    this.start();
    this.api
      .lowStock()
      .pipe(finalize(() => this.stopLoading()))
      .subscribe({
        next: (v) => {
          this.lowStock.set(v.items);
          this.lowStockTotal.set(v.totalElements ?? v.items.length);
          this.done(initial, true);
        },
        error: () => this.done(initial, false),
      });
  }

  setDays(days: number): void {
    if (days === this.days() || this.loading()) return;
    this.days.set(days);
    this.fetchDaily(false, days);
  }

  setMetric(metric: Metric): void {
    this.metric.set(metric);
  }
}
