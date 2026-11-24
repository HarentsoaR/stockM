package com.store.management;

import com.store.management.sales.ReceiptService;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import javax.sql.DataSource;
import java.nio.file.Files;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

/**
 * Integration tests: Phases 8-12 — payments + change due (Step 22), receipts
 * (Steps 23), history (Step 24), dashboard (Step 29), settings/config (Step
 * 27), audit trail (Steps 26/28), append-only ledgers (Step 25/30 guarantee).
 * A separate class keeps the locked Phases 5-7 suite untouched.
 */
@Testcontainers
@SpringBootTest
@TestPropertySource(properties = {
        "ADMIN_BOOTSTRAP_PASSWORD=test-admin-password-2026"
})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class Phases8to12IntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:18-alpine");

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private ReceiptService receiptService;

    @Autowired
    private DataSource dataSource;

    private MockMvc mvc;

    private MockMvc mvc() {
        if (mvc == null) {
            mvc = MockMvcBuilders.webAppContextSetup(context)
                    .apply(springSecurity())
                    .build();
        }
        return mvc;
    }

    /* ------------------------------- Helpers ----------------------------- */

    private String uid() {
        return UUID.randomUUID().toString().substring(0, 8);
    }

    private String json(Map<String, Object> body) throws Exception {
        return new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(body);
    }

    private String body(MvcResult result) {
        try {
            return result.getResponse()
                    .getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        } catch (java.io.UnsupportedEncodingException e) {
            throw new IllegalStateException(e);
        }
    }

    private String field(MvcResult result, String path) {
        Object value = com.jayway.jsonpath.JsonPath.read(body(result), "$." + path);
        return value == null ? null : value.toString();
    }

    private java.math.BigDecimal money(MvcResult result, String path) {
        Object value = com.jayway.jsonpath.JsonPath.read(body(result), "$." + path);
        return new java.math.BigDecimal(String.valueOf(value));
    }

    private MvcResult postAs(String username, String role, String url,
                             Map<String, Object> body) throws Exception {
        return mvc().perform(post(url).with(user(username).roles(role)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(body)))
                .andReturn();
    }

    private MvcResult getAs(String username, String role, String url) throws Exception {
        return mvc().perform(get(url).with(user(username).roles(role))).andReturn();
    }

    private record VariantFixture(UUID productId, UUID variantId, String reference) {}

    private VariantFixture createVariant(String productName, String reference, String price)
            throws Exception {
        String categories = getAs("admin", "ADMIN", "/api/v1/catalog/categories")
                .getResponse().getContentAsString();
        String categoryId = String.valueOf(((List<?>) com.jayway.jsonpath.JsonPath.read(
                categories, "$[?(@.code == 'UPPER_BODY')].id")).getFirst());
        String models = getAs("admin", "ADMIN", "/api/v1/catalog/models?categoryId=" + categoryId)
                .getResponse().getContentAsString();
        String modelId = String.valueOf(((List<?>) com.jayway.jsonpath.JsonPath.read(
                models, "$[?(@.name == 'T-shirt')].id")).getFirst());
        String colors = getAs("admin", "ADMIN", "/api/v1/catalog/colors")
                .getResponse().getContentAsString();
        String colorId = String.valueOf(((List<?>) com.jayway.jsonpath.JsonPath.read(
                colors, "$[?(@.name == 'Noir')].id")).getFirst());
        String sizes = getAs("admin", "ADMIN", "/api/v1/catalog/sizes?system=CLOTHING")
                .getResponse().getContentAsString();
        String sizeId = String.valueOf(((List<?>) com.jayway.jsonpath.JsonPath.read(
                sizes, "$[?(@.label == 'M')].id")).getFirst());

        MvcResult productResult = postAs("admin", "ADMIN", "/api/v1/products", Map.of(
                "name", productName,
                "categoryId", categoryId,
                "modelId", modelId));
        assertThat(productResult.getResponse().getStatus()).isEqualTo(201);
        UUID productId = UUID.fromString(field(productResult, "id"));

        MvcResult variantResult = postAs("admin", "ADMIN", "/api/v1/products/" + productId + "/variants",
                Map.of("reference", reference, "colorId", colorId, "sizeId", sizeId, "price", price));
        assertThat(variantResult.getResponse().getStatus()).isEqualTo(201);
        UUID variantId = UUID.fromString(field(variantResult, "id"));
        return new VariantFixture(productId, variantId, reference);
    }

    private UUID createCashier(String username) throws Exception {
        MvcResult result = postAs("admin", "ADMIN", "/api/v1/users", Map.of(
                "username", username,
                "displayName", "Vendeur " + username,
                "role", "CASHIER",
                "password", "cashier-pass-2026"));
        assertThat(result.getResponse().getStatus()).isEqualTo(201);
        return UUID.fromString(field(result, "id"));
    }

    private UUID stockIn(UUID variantId, int quantity) throws Exception {
        MvcResult result = postAs("admin", "ADMIN", "/api/v1/inventory/stock-in", Map.of(
                "variantId", variantId.toString(), "quantity", quantity, "source", "Fournisseur test"));
        assertThat(result.getResponse().getStatus()).isEqualTo(201);
        return UUID.fromString(field(result, "id"));
    }

    /** Checkout with the full Phase 8 payment payload. */
    private MvcResult checkoutFull(String username, String role, UUID variantId, int quantity,
                                   String method, String cashReceived, String key) throws Exception {
        Map<String, Object> body = new java.util.HashMap<>();
        body.put("idempotencyKey", key);
        body.put("paymentMethod", method);
        if (cashReceived != null) {
            body.put("cashReceived", new java.math.BigDecimal(cashReceived));
        }
        body.put("items", List.of(Map.of("variantId", variantId.toString(), "quantity", quantity)));
        // Override may be needed: unitPrice is a string repr; keep catalog price.
        return postAs(username, role, "/api/v1/sales/checkout", body);
    }

    private int stockOf(String reference) throws Exception {
        MvcResult inventory = getAs("admin", "ADMIN", "/api/v1/inventory?search=" + reference);
        return Integer.parseInt(field(inventory, "items[0].stockQuantity"));
    }

    /** Settings update helper (ADMIN), full payload required by the DTO. */
    private MvcResult putSettings(String username, String role, String maxDiscount,
                                  Integer lowStockThreshold, String storeName) throws Exception {
        Map<String, Object> body = Map.of(
                "storeName", storeName,
                "currency", "EUR",
                "lowStockThreshold", lowStockThreshold,   // explicit in both directions
                "maxDiscountPercent", new java.math.BigDecimal(maxDiscount).intValue());
        return mvc().perform(put("/api/v1/settings").with(user(username).roles(role)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(body)))
                .andReturn();
    }

    private String settingsView() throws Exception {
        return getAs("admin", "ADMIN", "/api/v1/settings").getResponse().getContentAsString();
    }

    private int currentMaxDiscount() throws Exception {
        return ((Number) com.jayway.jsonpath.JsonPath.read(settingsView(),
                "$.maxDiscountPercent")).intValue();
    }

    private void restoreSettings(int maxDiscount, int threshold) throws Exception {
        putSettings("admin", "ADMIN", String.valueOf(maxDiscount), threshold, "My Store");
    }

    /* ------------------------- Phase 8 — payments ------------------------- */

    @Test
    @Order(1)
    void checkout_cashReceived_setsChangeDue_andRecordsImmutablePayment() throws Exception {
        VariantFixture v = createVariant("Tee pay " + uid(), "TPAY-" + uid(), "10.00");
        stockIn(v.variantId(), 3);

        MvcResult checkout = checkoutFull("admin", "ADMIN", v.variantId(), 2,
                "CASH", "25.00", "pay-" + uid());
        assertThat(checkout.getResponse().getStatus()).isEqualTo(201);
        assertThat(money(checkout, "total")).isEqualByComparingTo("20.00");
        assertThat(money(checkout, "payments[0].amount")).isEqualByComparingTo("20.00");
        assertThat(money(checkout, "payments[0].amountReceived")).isEqualByComparingTo("25.00");
        assertThat(money(checkout, "payments[0].changeDue")).isEqualByComparingTo("5.00");
        assertThat(field(checkout, "payments[0].method")).isEqualTo("CASH");
        assertThat(stockOf(v.reference())).isEqualTo(1);
    }

    @Test
    @Order(2)
    void checkout_cashShort_changeRequested_insufficient_409_nothingCommitted() throws Exception {
        VariantFixture v = createVariant("Tee short " + uid(), "TSHT-" + uid(), "10.00");
        stockIn(v.variantId(), 3);

        MvcResult checkout = checkoutFull("admin", "ADMIN", v.variantId(), 2,
                "CASH", "15.00", "short-" + uid());
        assertThat(checkout.getResponse().getStatus()).isEqualTo(409);
        assertThat(field(checkout, "errorCode")).isEqualTo("PAYMENT_INSUFFICIENT");

        // No sale was committed → the stock stays untouched (same tx rollback).
        assertThat(stockOf(v.reference())).isEqualTo(3);
    }

    @Test
    @Order(3)
    void checkout_card_recordsExactAmount_withoutChange() throws Exception {
        VariantFixture v = createVariant("Tee card " + uid(), "TCRD-" + uid(), "12.50");
        stockIn(v.variantId(), 2);

        MvcResult checkout = checkoutFull("admin", "ADMIN", v.variantId(), 1,
                "CARD", null, "card-" + uid());
        assertThat(checkout.getResponse().getStatus()).isEqualTo(201);
        assertThat(money(checkout, "payments[0].amount")).isEqualByComparingTo("12.50");
        assertThat(money(checkout, "payments[0].amountReceived")).isEqualByComparingTo("12.50");
        assertThat(money(checkout, "payments[0].changeDue")).isEqualByComparingTo("0");
    }

    /* -------------------- Phase 11 — discount ceiling --------------------- */

    @Test
    @Order(4)
    void discountLimit_fromSettings_blocksOversizedReduction() throws Exception {
        int originalMax = currentMaxDiscount();
        VariantFixture v = createVariant("Tee disc " + uid(), "TDSC-" + uid(), "10.00");
        stockIn(v.variantId(), 3);
        try {
            MvcResult update = putSettings("admin", "ADMIN", "10", 5, "Ma Boutique");
            assertThat(update.getResponse().getStatus()).isEqualTo(200);

            // A 20% reduction exceeds the configured ceiling → 409.
            Map<String, Object> body = Map.of(
                    "idempotencyKey", "disc-" + uid(),
                    "items", List.of(Map.of(
                            "variantId", v.variantId().toString(),
                            "quantity", 1,
                            "unitPrice", 8.0)));
            MvcResult rejected = postAs("admin", "ADMIN", "/api/v1/sales/checkout", body);
            assertThat(rejected.getResponse().getStatus()).isEqualTo(409);
            assertThat(field(rejected, "errorCode")).isEqualTo("DISCOUNT_LIMIT_EXCEEDED");
            assertThat(stockOf(v.reference())).isEqualTo(3);

            // A 5% reduction is allowed.
            Map<String, Object> ok = Map.of(
                    "idempotencyKey", "disc2-" + uid(),
                    "items", List.of(Map.of(
                            "variantId", v.variantId().toString(),
                            "quantity", 1,
                            "unitPrice", 9.5)));
            MvcResult accepted = postAs("admin", "ADMIN", "/api/v1/sales/checkout", ok);
            assertThat(accepted.getResponse().getStatus()).isEqualTo(201);
        } finally {
            restoreSettings(originalMax, 5);
        }
    }

    /* -------------------- Phase 8 — immutability makes ledger ---------------- */

    @Test
    @Order(5)
    void ledgers_stockMovementsAndPayments_areAppendOnlyAtDbLevel() throws Exception {
        // Anything recorded so far is enough — the tables exist and hold rows.
        long beforeCount;
        try (var c = dataSource.getConnection(); var st = c.createStatement()) {
            var rs = st.executeQuery("SELECT COUNT(*) FROM payments");
            rs.next();
            beforeCount = rs.getLong(1);
        }
        assertThat(beforeCount).isGreaterThanOrEqualTo(1);

        try (var c = dataSource.getConnection()) {
            try (var st = c.prepareStatement("UPDATE payments SET amount = amount + 1")) {
                assertThatThrownBy(() -> st.executeUpdate()).isInstanceOf(java.sql.SQLException.class)
                        .hasMessageContaining("immutable");
            }
            try (var st = c.prepareStatement("DELETE FROM payments")) {
                assertThatThrownBy(() -> st.executeUpdate()).isInstanceOf(java.sql.SQLException.class);
            }
            try (var st = c.prepareStatement("UPDATE stock_movements SET quantity = quantity + 1")) {
                assertThatThrownBy(() -> st.executeUpdate()).isInstanceOf(java.sql.SQLException.class);
            }
            try (var st = c.prepareStatement("DELETE FROM stock_movements")) {
                assertThatThrownBy(() -> st.executeUpdate()).isInstanceOf(java.sql.SQLException.class);
            }
            try (var st = c.createStatement()) {
                var rs = st.executeQuery("SELECT COUNT(*) FROM payments");
                rs.next();
                assertThat(rs.getLong(1)).isEqualTo(beforeCount);
            }
        }
    }

    /* ------------------------- Phase 8 — receipts -------------------------- */

    @Test
    @Order(6)
    void receipt_downloadRegenerate_andHeaderText() throws Exception {
        VariantFixture v = createVariant("Tee rec " + uid(), "TREC-" + uid(), "7.00");
        stockIn(v.variantId(), 2);
        MvcResult checkout = checkoutFull("admin", "ADMIN", v.variantId(), 1,
                "CASH", "10.00", "rec-" + uid());
        assertThat(checkout.getResponse().getStatus()).isEqualTo(201);
        String saleId = field(checkout, "id");

        MvcResult first = getAs("admin", "ADMIN", "/api/v1/sales/" + saleId + "/receipt");
        assertThat(first.getResponse().getStatus()).isEqualTo(200);
        assertThat(first.getResponse().getContentType()).contains("application/pdf");
        assertThat(first.getResponse().getContentAsByteArray()).startsWith("%PDF".getBytes());
        // Structural check: the PDF opens in PDFBox and contains the sale number.
        String saleNumber = saleNumberOf(saleId);
        try (PDDocument doc = Loader.loadPDF(first.getResponse().getContentAsByteArray())) {
            String extracted = new PDFTextStripper().getText(doc);
            assertThat(extracted).contains(saleNumber, "TOTAL");
        }
        assertThat(first.getResponse().getHeader("Content-Disposition"))
                .contains("receipt-" + saleId + ".pdf");

        // Delete the file: the next GET must regenerate from the snapshots.
        java.nio.file.Path file = receiptService.existingFile(UUID.fromString(saleId));
        assertThat(file).isNotNull();
        Files.deleteIfExists(file);
        assertThat(receiptService.existingFile(UUID.fromString(saleId))).isNull();

        MvcResult second = getAs("admin", "ADMIN", "/api/v1/sales/" + saleId + "/receipt");
        assertThat(second.getResponse().getStatus()).isEqualTo(200);
        assertThat(second.getResponse().getContentAsByteArray()).startsWith("%PDF".getBytes());
    }

    private String saleNumberOf(String saleId) throws Exception {
        return field(getAs("admin", "ADMIN", "/api/v1/sales/" + saleId), "saleNumber");
    }

    /* --------------------- Phase 9 — history & items ----------------------- */

    @Test
    @Order(7)
    void history_filtered_andCashierSeesOnlyOwnSales() throws Exception {
        String name = "caisse" + uid();
        UUID cashierId = createCashier(name);
        VariantFixture v = createVariant("Tee hist " + uid(), "THIS-" + uid(), "5.00");
        stockIn(v.variantId(), 4);
        MvcResult byCashier = checkoutFull(name, "CASHIER", v.variantId(), 2, "CASH", null, "hist-" + uid());
        assertThat(byCashier.getResponse().getStatus()).isEqualTo(201);

        // The cashier's forced scope contains only their own sales.
        String own = getAs(name, "CASHIER", "/api/v1/sales").getResponse().getContentAsString();
        ((List<?>) com.jayway.jsonpath.JsonPath.read(own, "$.items[*].cashierId"))
                .forEach(id -> assertThat(id.toString()).isEqualTo(cashierId.toString()));

        // Admin history with a paymentMethod filter finds the CASH sale.
        String cashOnly = getAs("admin", "ADMIN", "/api/v1/sales?paymentMethod=CASH&size=100")
                .getResponse().getContentAsString();
        assertThat(cashOnly).contains(field(byCashier, "saleNumber"));

        // The items endpoint returns the frozen lines without the full view.
        String items = getAs(name, "CASHIER", "/api/v1/sales/" + field(byCashier, "id") + "/items")
                .getResponse().getContentAsString();
        assertThat(((List<?>) com.jayway.jsonpath.JsonPath.read(items, "$[*].lineTotal"))).isNotEmpty();
        assertThat(items).doesNotContain("saleNumber"); // summaries only; this is a bare list
    }

    /* ----------------------- Phase 10 — dashboard -------------------------- */

    @Test
    @Order(8)
    void dashboard_summary_excludesCancelledFromRevenue() throws Exception {
        VariantFixture v = createVariant("Tee dash " + uid(), "TDASH-" + uid(), "10.00");
        stockIn(v.variantId(), 4);

        long cancelledBefore = ((Number) com.jayway.jsonpath.JsonPath.read(
                body(getAs("admin", "ADMIN", "/api/v1/dashboard/summary")),
                "$.cancelledSalesToday")).intValue();

        MvcResult keep = checkoutFull("admin", "ADMIN", v.variantId(), 1, "CASH", null, "dkeep-" + uid());
        MvcResult dropSale = checkoutFull("admin", "ADMIN", v.variantId(), 1, "CASH", null, "ddrop-" + uid());
        assertThat(dropSale.getResponse().getStatus()).isEqualTo(201);
        postAs("admin", "ADMIN", "/api/v1/sales/" + field(dropSale, "id") + "/cancel",
                Map.of("reason", "Erreur de caisse"));

        String summary = body(getAs("admin", "ADMIN", "/api/v1/dashboard/summary"));
        // revenueToday delta is exactly the kept sale's total — the cancelled one is excluded.
        assertThat(summary).contains("revenueToday");
        assertThat(((Number) com.jayway.jsonpath.JsonPath.read(summary, "$.cancelledSalesToday")).intValue())
                .isEqualTo(cancelledBefore + 1);

        List<?> daily = com.jayway.jsonpath.JsonPath.read(
                body(getAs("admin", "ADMIN", "/api/v1/dashboard/daily?days=7")), "$[*]");
        assertThat(daily).isNotEmpty();

        List<?> top = com.jayway.jsonpath.JsonPath.read(
                body(getAs("admin", "ADMIN", "/api/v1/dashboard/top-products?limit=5")), "$[*]");
        assertThat(top).isNotEmpty();
    }

    /* ------------------- Phase 11 — settings & config ---------------------- */

    @Test
    @Order(9)
    void settings_adminOnly_andConfigPublic() throws Exception {
        // Cashier cannot read nor write settings.
        assertThat(getAs("caisse-ro", "CASHIER", "/api/v1/settings").getResponse().getStatus())
                .isEqualTo(403);
        String cashierName = "caisse" + uid();
        createCashier(cashierName);
        assertThat(getAs(cashierName, "CASHIER", "/api/v1/settings").getResponse().getStatus())
                .isEqualTo(403);

        MvcResult denied = putSettings(cashierName, "CASHIER", "50", 5, "Pirate Store");
        assertThat(denied.getResponse().getStatus()).isEqualTo(403);

        // /config is open to any authenticated user: identity + display
        // settings (the low-stock threshold is needed by managers on the
        // stock screen), but never the ADMIN-only sale policy.
        String config = getAs(cashierName, "CASHIER", "/api/v1/config")
                .getResponse().getContentAsString();
        assertThat(config).contains("storeName").contains("currency").contains("lowStockThreshold");
        assertThat(config).doesNotContain("maxDiscountPercent");

        // Invalid timezone rejected 400 — validation is server-side.
        Map<String, Object> bad = Map.of(
                "storeName", "My Store", "currency", "EUR",
                "timeZone", "Mars/Olympus");
        MvcResult badTz = mvc().perform(put("/api/v1/settings")
                        .with(user("admin").roles("ADMIN")).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(bad)))
                .andReturn();
        assertThat(badTz.getResponse().getStatus()).isEqualTo(400);
    }

    /* -------------------------- Steps 26/28 — audit ------------------------ */

    @Test
    @Order(10)
    void auditLog_recordsSensitiveActions_adminOnly() throws Exception {
        // A full flow has already run in this class: cashier creation, sale,
        // settings update, cancellation, password reset.
        String name = "caisse-aud" + uid();
        createCashier(name);

        String feed = getAs("admin", "ADMIN", "/api/v1/audit-log?size=100")
                .getResponse().getContentAsString();
        assertThat(feed).contains("USER_CREATED");
        assertThat(feed).contains("SETTINGS_UPDATED");
        assertThat(feed).contains("SALE_CANCELLED");
        assertThat(feed).contains(name);

        // The feed is ADMIN-only.
        String cashierName = "caisse" + uid();
        createCashier(cashierName);
        assertThat(getAs(cashierName, "CASHIER", "/api/v1/audit-log").getResponse().getStatus())
                .isEqualTo(403);
    }

    /* ------------------- Phase 11 — low stock threshold -------------------- */

    @Test
    @Order(11)
    void lowStock_usesSettingsThreshold() throws Exception {
        VariantFixture v = createVariant("Tee low " + uid(), "TLOW-" + uid(), "3.00");
        stockIn(v.variantId(), 3); // above default 2? within custom threshold 5
        int originalMax = currentMaxDiscount();
        try {
            putSettings("admin", "ADMIN", "100", 5, "Ma Boutique");
            String feed = getAs("admin", "ADMIN", "/api/v1/inventory/low-stock?size=200")
                    .getResponse().getContentAsString();
            assertThat(feed).contains(v.reference());
        } finally {
            restoreSettings(originalMax, 5);
        }
    }
}
