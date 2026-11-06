package com.store.management.dashboard;

import com.store.management.common.pagination.PageResponse;
import com.store.management.inventory.dto.InventoryDtos.InventoryItemView;
import com.store.management.inventory.InventoryService;
import com.store.management.settings.SettingsService;
import com.store.management.settings.StoreSettings;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

/**
 * Dashboard and reports (Step 29, Phase 10). Aggregations run in SQL —
 * never by hydrating sales in memory. Business definitions (kept explicit):
 *
 * <ul>
 *   <li><b>Revenue</b> = Σ sale.total over COMPLETED sales only; cancelled
 *       sales are excluded (a cancelled sale is customer noise, not income);</li>
 *   <li><b>Days/months</b> are grouped in the STORE timezone
 *       (store_settings.time_zone, falling back to STORE_TIMEZONE env);</li>
 *   <li><b>Sale totals vs cash received are never mixed</b>: revenue reports
 *       use sales.total; the ledger view of payments is separate (Phase 8).</li>
 * </ul>
 */
@Service
public class DashboardService {

    private final JdbcTemplate jdbc;
    private final SettingsService settingsService;
    private final InventoryService inventoryService;
    private final String envTimeZone;

    public DashboardService(JdbcTemplate jdbc, SettingsService settingsService,
                            InventoryService inventoryService,
                            @Value("${app.store.time-zone:UTC}") String envTimeZone) {
        this.jdbc = jdbc;
        this.settingsService = settingsService;
        this.inventoryService = inventoryService;
        this.envTimeZone = envTimeZone;
    }

    /* ------------------------------- Views -------------------------------- */

    public record TodaySummary(
            long completedSalesToday, long cancelledSalesToday,
            BigDecimal revenueToday, BigDecimal discountsToday,
            BigDecimal averageTicket, String timeZone) {}

    public record DailyPoint(String day, long sales, BigDecimal revenue, BigDecimal discounts) {}
    public record MonthlyPoint(String month, long sales, BigDecimal revenue, BigDecimal discounts) {}

    public record TopProduct(String productName, long unitsSold, BigDecimal revenue) {}

    /* ------------------------------ Queries ------------------------------- */

    /** Today (store timezone): COMPLETED only for revenue; CANCELLED only counted. */
    @Transactional(readOnly = true)
    public TodaySummary summary() {
        ZoneId zone = storeZone();
        LocalDate today = LocalDate.now(zone);
        Instant from = today.atStartOfDay(zone).toInstant();
        Instant to = today.plusDays(1).atStartOfDay(zone).toInstant();

        return jdbc.queryForObject("""
                SELECT
                  COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END), 0)              AS completed,
                  COALESCE(SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END), 0)              AS cancelled,
                  COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN total ELSE 0 END), 0)::numeric  AS revenue,
                  COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN total_discount ELSE 0 END), 0)  AS discounts,
                  COALESCE(AVG(CASE WHEN status = 'COMPLETED' THEN total END), 0)::numeric         AS avg_ticket
                FROM sales
                WHERE created_at >= ? AND created_at < ?
                """,
                (rs, i) -> new TodaySummary(
                        rs.getLong(1), rs.getLong(2),
                        rs.getBigDecimal(3), rs.getBigDecimal(4),
                        rs.getBigDecimal(5).setScale(2, java.math.RoundingMode.HALF_UP),
                        zone.getId()),
                        // PG JDBC cannot infer Instant — an explicit Timestamp is required.
                java.sql.Timestamp.from(from), java.sql.Timestamp.from(to));
    }

    /** Daily series over the last `days` days, store-timezone grouped. */
    @Transactional(readOnly = true)
    public List<DailyPoint> daily(int days) {
        int bounded = Math.min(Math.max(days, 1), 366);
        return dailyMonthlySeries(bounded, false)
                .stream().map(r -> (DailyPoint) r).toList();
    }

    /** Monthly series over the last `months` months, store-timezone grouped. */
    @Transactional(readOnly = true)
    public List<MonthlyPoint> monthly(int months) {
        int bounded = Math.min(Math.max(months, 1), 48);
        return dailyMonthlySeries(-bounded, true)
                .stream().map(r -> (MonthlyPoint) r).toList();
    }

    /** Convenience alias for the default planning view: 12 months. */
    @Transactional(readOnly = true)
    public List<MonthlyPoint> last12Months() {
        return monthly(12);
    }

    /** Best sellers over COMPLETED sales, by FROZEN product_name snapshot. */
    @Transactional(readOnly = true)
    public List<TopProduct> topProducts(int limit) {
        int bounded = Math.min(Math.max(limit, 1), 50);
        return jdbc.query("""
                SELECT si.product_name,
                       SUM(si.quantity)::bigint                    AS units,
                       SUM(si.line_total)::numeric(12,2)           AS revenue
                FROM sale_items si
                JOIN sales s ON s.id = si.sale_id AND s.status = 'COMPLETED'
                GROUP BY si.product_name
                ORDER BY units DESC, revenue DESC
                LIMIT ?
                """,
                (rs, i) -> new TopProduct(rs.getString(1), rs.getLong(2), rs.getBigDecimal(3)),
                bounded);
    }

    /** Low stock feeds from the inventory service (settings threshold, Step 27). */
    @Transactional(readOnly = true)
    public PageResponse<InventoryItemView> lowStock() {
        return inventoryService.lowStock(
                org.springframework.data.domain.PageRequest.of(0,
                        com.store.management.common.pagination.PageUtils.MAX_PAGE_SIZE),
                null);
    }

    /* ------------------------------ Internals ------------------------------ */

    private ZoneId storeZone() {
        try {
            StoreSettings s = settingsService.get();
            if (s.getTimeZone() != null && !"STORE_TIMEZONE".equals(s.getTimeZone())) {
                return ZoneId.of(s.getTimeZone());
            }
        } catch (RuntimeException ignored) {
            // settings unavailable → env default
        }
        try {
            return ZoneId.of(envTimeZone);
        } catch (Exception e) {
            return ZoneId.of("UTC");
        }
    }

    /**
     * One SQL for both granularities: `months > 0` groups by month, else by
     * day over the last |days| days. The store timezone is passed as a
     * parameter so PostgreSQL computes the calendar in the shop's day.
     */
    private List<Record> dailyMonthlySeries(int daysOrMonths, boolean monthly) {
        ZoneId z = storeZone();
        String zone = z.getId();
        // Java-side lower bound: deterministic, timezone-aware, parameterized.
        Instant since;
        if (monthly) {
            since = LocalDate.now(z).minusMonths(Math.abs(daysOrMonths) - 1L)
                    .withDayOfMonth(1).atStartOfDay(z).toInstant();
        } else {
            since = LocalDate.now(z).minusDays(Math.abs(daysOrMonths) - 1L)
                    .atStartOfDay(z).toInstant();
        }
        String bucket = monthly
                ? "to_char((created_at AT TIME ZONE ?), 'YYYY-MM')"
                : "to_char((created_at AT TIME ZONE ?), 'YYYY-MM-DD')";
        String sql = """
                SELECT %s AS bucket,
                       COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END), 0)::bigint AS sales,
                       COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN total ELSE 0 END), 0)::numeric(12,2) AS revenue,
                       COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN total_discount ELSE 0 END), 0)::numeric(12,2) AS discounts
                FROM sales
                WHERE created_at >= ?
                GROUP BY bucket
                ORDER BY bucket ASC
                """.formatted(bucket);
        return jdbc.query(sql, (rs, i) -> {
            String label = rs.getString(1);
            long sales = rs.getLong(2);
            BigDecimal revenue = rs.getBigDecimal(3);
            BigDecimal discounts = rs.getBigDecimal(4);
            return monthly
                    ? new MonthlyPoint(label, sales, revenue, discounts)
                    : new DailyPoint(label, sales, revenue, discounts);
        }, zone, java.sql.Timestamp.from(since));
    }
}
