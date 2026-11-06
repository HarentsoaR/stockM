import { Injectable } from '@angular/core';
import { DailyPoint, MonthlyPoint, TodaySummary, TopProduct } from '../models/dashboard';
import { InventoryItemView } from '../models/inventory';
import { PageResponse } from '../models/api';
import { BaseApi } from './base.api';

/** Mirrors DashboardController (/api/v1/dashboard) — ADMIN, MANAGER only. */
@Injectable({ providedIn: 'root' })
export class DashboardApi extends BaseApi {
  summary() {
    return this.http.get<TodaySummary>(`${this.baseUrl}/dashboard/summary`);
  }

  /** Revenue by day, up to `days` back from today (store timezone). */
  daily(days?: number) {
    return this.http.get<DailyPoint[]>(`${this.baseUrl}/dashboard/daily`, {
      params: this.params({ days }),
    });
  }

  /** Revenue by month, up to `months` back. */
  monthly(months?: number) {
    return this.http.get<MonthlyPoint[]>(`${this.baseUrl}/dashboard/monthly`, {
      params: this.params({ months }),
    });
  }

  last12Months() {
    return this.http.get<MonthlyPoint[]>(`${this.baseUrl}/dashboard/last-12-months`);
  }

  topProducts(limit?: number) {
    return this.http.get<TopProduct[]>(`${this.baseUrl}/dashboard/top-products`, {
      params: this.params({ limit }),
    });
  }

  lowStock() {
    return this.http.get<PageResponse<InventoryItemView>>(`${this.baseUrl}/dashboard/low-stock`);
  }
}
