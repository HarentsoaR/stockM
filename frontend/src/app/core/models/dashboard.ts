/** Dashboard — mirrors com.store.management.dashboard.controller.DashboardController. */

export interface TodaySummary {
  completedSalesToday: number;
  cancelledSalesToday: number;
  revenueToday: number;
  discountsToday: number;
  averageTicket: number;
  timeZone: string;
}

/** `day` is `YYYY-MM-DD`, store-tz day boundary. */
export interface DailyPoint {
  day: string;
  sales: number;
  revenue: number;
  discounts: number;
}

/** `month` is `YYYY-MM`, store-tz month boundary. */
export interface MonthlyPoint {
  month: string;
  sales: number;
  revenue: number;
  discounts: number;
}

export interface TopProduct {
  productName: string;
  unitsSold: number;
  revenue: number;
}
