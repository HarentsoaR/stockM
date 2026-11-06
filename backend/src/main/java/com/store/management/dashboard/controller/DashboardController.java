package com.store.management.dashboard.controller;

import com.store.management.common.pagination.PageResponse;
import com.store.management.dashboard.DashboardService;
import com.store.management.dashboard.DashboardService.DailyPoint;
import com.store.management.dashboard.DashboardService.MonthlyPoint;
import com.store.management.dashboard.DashboardService.TodaySummary;
import com.store.management.dashboard.DashboardService.TopProduct;
import com.store.management.inventory.dto.InventoryDtos.InventoryItemView;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Dashboard API (Step 29). Financial reporting is ADMIN/MANAGER only:
 * revenue data is restricted by role, per the planning decision.
 */
@RestController
@RequestMapping("/api/v1/dashboard")
@Tag(name = "dashboard", description = "Today summary, daily/monthly series, top products, low stock")
@SecurityRequirement(name = "sessionCookie")
public class DashboardController {

    private final DashboardService dashboardService;

    public DashboardController(DashboardService dashboardService) {
        this.dashboardService = dashboardService;
    }

    @Operation(summary = "Today: completed/cancelled counts, revenue, discounts, average ticket")
    @GetMapping("/summary")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public TodaySummary summary() {
        return dashboardService.summary();
    }

    @Operation(summary = "Daily series over the last N days (default 14)")
    @GetMapping("/daily")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public List<DailyPoint> daily(@RequestParam(defaultValue = "14") int days) {
        return dashboardService.daily(days);
    }

    @Operation(summary = "Monthly series over the last N months (default 12)")
    @GetMapping("/monthly")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public List<MonthlyPoint> monthly(@RequestParam(defaultValue = "12") int months) {
        return dashboardService.monthly(months);
    }

    @Operation(summary = "Monthly series over the last 12 months")
    @GetMapping("/last-12-months")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public List<MonthlyPoint> last12Months() {
        return dashboardService.last12Months();
    }

    @Operation(summary = "Best sellers over completed sales")
    @GetMapping("/top-products")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public List<TopProduct> topProducts(@RequestParam(defaultValue = "5") int limit) {
        return dashboardService.topProducts(limit);
    }

    @Operation(summary = "Low stock report (settings threshold)")
    @GetMapping("/low-stock")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public PageResponse<InventoryItemView> lowStock() {
        return dashboardService.lowStock();
    }
}
