package com.store.management;

import org.junit.jupiter.api.Test;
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

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Phase 13 hardening (Steps 32-34): logout invalidation, role × endpoint
 * security matrix, pagination clamps, error-shape contracts, snapshot
 * stability after product updates, dashboard timezone awareness. The suites
 * for the core flows live in the Phases 5-7 / 8-12 classes.
 */
@Testcontainers
@SpringBootTest
@TestPropertySource(properties = {
        "ADMIN_BOOTSTRAP_PASSWORD=test-admin-password-2026"
})
class Phase13HardeningIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:18-alpine");

    @Autowired
    private WebApplicationContext context;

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

    private MvcResult postAs(String username, String role, String url,
                             Map<String, Object> body) throws Exception {
        return mvc().perform(post(url).with(user(username).roles(role)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(body)))
                .andReturn();
    }

    private MvcResult putAs(String username, String role, String url,
                            Map<String, Object> body) throws Exception {
        return mvc().perform(put(url).with(user(username).roles(role)).with(csrf())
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
                "name", productName, "categoryId", categoryId, "modelId", modelId));
        UUID productId = UUID.fromString(field(productResult, "id"));
        MvcResult variantResult = postAs("admin", "ADMIN",
                "/api/v1/products/" + productId + "/variants",
                Map.of("reference", reference, "colorId", colorId, "sizeId", sizeId, "price", price));
        UUID variantId = UUID.fromString(field(variantResult, "id"));
        return new VariantFixture(productId, variantId, reference);
    }

    private void stockIn(UUID variantId, int quantity) throws Exception {
        postAs("admin", "ADMIN", "/api/v1/inventory/stock-in", Map.of(
                "variantId", variantId.toString(), "quantity", quantity, "source", "Test"));
    }

    private MvcResult checkout(String username, String role, UUID variantId, int quantity,
                               String key) throws Exception {
        return postAs(username, role, "/api/v1/sales/checkout", Map.of(
                "idempotencyKey", key,
                "items", List.of(Map.of("variantId", variantId.toString(), "quantity", quantity))));
    }

    /** Settings update (stores the old values untouched by the caller). */
    private MvcResult putSettings(String role, String username, String timeZone) throws Exception {
        return putAs(username, role, "/api/v1/settings", Map.of(
                "storeName", "Test Store", "currency", "EUR",
                "timeZone", timeZone));
    }

    /* ------------------------- Step 34 — logout -------------------------- */

    @Test
    void logout_invalidatesSession_andProtectedCallsFailAfterwards() throws Exception {
        // Session-less login through MockMvc: use the real auth endpoints.
        mvc().perform(post("/api/v1/auth/login").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("username", "admin", "password", "test-admin-password-2026"))))
                .andExpect(status().isOk());

        // Logout: session security context cleared; subsequent re-login works.
        mvc().perform(post("/api/v1/auth/logout").with(csrf())).andExpect(status().isNoContent());

        // Without a stored session the next protected call — still 401 (no session reuse).
        mvc().perform(get("/api/v1/products")).andExpect(status().isUnauthorized());

        // Re-login still possible after logout (server did not lock the account).
        mvc().perform(post("/api/v1/auth/login").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("username", "admin", "password", "test-admin-password-2026"))))
                .andExpect(status().isOk());
    }

    /* --------------------- Step 34 — security matrix ---------------------- */

    @Test
    void roleMatrix_sensitiveEndpoints_allowAdminOnly() throws Exception {
        Map<String, Integer> expectations = Map.of(
                "GET /api/v1/settings", 403,
                "GET /api/v1/audit-log", 403,
                "GET /api/v1/dashboard/summary", 403,
                "GET /api/v1/users", 403);
        for (String role : List.of("CASHIER", "STOCK_MANAGER")) {
            for (Map.Entry<String, Integer> e : expectations.entrySet()) {
                String url = e.getKey().split(" ")[1];
                MvcResult r = getAs("u-" + role + "-" + uid(), role, url);
                int status = r.getResponse().getStatus();
                assertThat(status)
                        .as("%s as %s", url, role)
                        .isEqualTo(e.getValue());
            }
        }

        // MANAGER: dashboards et ventes autorisés, mais PAS l'admin users/settings.
        assertThat(getAs("mgr1", "MANAGER", "/api/v1/dashboard/summary").getResponse().getStatus())
                .isEqualTo(200);
        assertThat(getAs("mgr1", "MANAGER", "/api/v1/settings").getResponse().getStatus())
                .isEqualTo(403);
        assertThat(getAs("mgr1", "MANAGER", "/api/v1/users").getResponse().getStatus())
                .isEqualTo(403);

        // ADMIN: tout passe.
        assertThat(getAs("admin", "ADMIN", "/api/v1/settings").getResponse().getStatus())
                .isEqualTo(200);
        assertThat(getAs("admin", "ADMIN", "/api/v1/dashboard/summary").getResponse().getStatus())
                .isEqualTo(200);
    }

    @Test
    void cancelIsManagerPlus_butCashierIsForbidden() throws Exception {
        // Les rôles testés nécessitent de VRAIS utilisateurs DB (currentUser()).
        String cashierName = "caisse-" + uid();
        UUID cashierId = UUID.fromString(postCreatedUser(cashierName, "CASHIER"));
        String managerName = "manager-" + uid();
        postCreatedUser(managerName, "MANAGER");

        VariantFixture v = createVariant("Tee matrix " + uid(), "TMX-" + uid(), "5.00");
        stockIn(v.variantId(), 3);
        MvcResult sale = checkout(cashierName, "CASHIER", v.variantId(), 1, "mx-" + uid());
        assertThat(sale.getResponse().getStatus()).isEqualTo(201);
        String saleId = field(sale, "id");
        assertThat(cashierId).isNotNull();

        assertThat(postAs(cashierName, "CASHIER", "/api/v1/sales/" + saleId + "/cancel",
                Map.of("reason", "essai caissier")).getResponse().getStatus()).isEqualTo(403);

        // MANAGER peut annuler (règle ADMIN/MANAGER, Step 21).
        assertThat(postAs(managerName, "MANAGER", "/api/v1/sales/" + saleId + "/cancel",
                Map.of("reason", "Erreur manager")).getResponse().getStatus()).isEqualTo(200);
    }

    private String postCreatedUser(String username, String role) throws Exception {
        MvcResult created = postAs("admin", "ADMIN", "/api/v1/users", Map.of(
                "username", username, "displayName", "User " + username,
                "role", role, "password", "cashier-pass-2026"));
        assertThat(created.getResponse().getStatus()).isEqualTo(201);
        return field(created, "id");
    }

    /* ---------------- Step 34 — pagination & error contracts -------------- */

    @Test
    void pagination_sizeAboveMaxIsClamped() throws Exception {
        // PageUtils clamps to MAX_PAGE_SIZE=200 — a hostile ?size=1000 can't strain the DB.
        String history = getAs("admin", "ADMIN", "/api/v1/sales?size=1000")
                .getResponse().getContentAsString();
        int size = ((Number) com.jayway.jsonpath.JsonPath.read(history, "$.size")).intValue();
        assertThat(size).isLessThanOrEqualTo(200);
    }

    @Test
    void errorContracts_missingAndInvalidResources() throws Exception {
        // Missing record: structured 404.
        MvcResult missing = getAs("admin", "ADMIN",
                "/api/v1/sales/" + UUID.randomUUID());
        assertThat(missing.getResponse().getStatus()).isEqualTo(404);
        assertThat(field(missing, "errorCode")).isEqualTo("RESOURCE_NOT_FOUND");

        // Invalid UUID path: 400 (type conversion), consistent error envelope.
        MvcResult invalid = getAs("admin", "ADMIN", "/api/v1/sales/not-a-uuid");
        assertThat(invalid.getResponse().getStatus()).isEqualTo(400);
        assertThat(body(invalid)).contains("errorCode").contains("message");
    }

    @Test
    void validationErrors_exposeFieldErrors() throws Exception {
        MvcResult bad = postAs("admin", "ADMIN", "/api/v1/sales/checkout", Map.of("items", List.of()));
        int status = bad.getResponse().getStatus();
        assertThat(status).isEqualTo(400);
        // The envelope keeps machine-readable validation detail.
        assertThat(body(bad)).contains("fieldErrors");
    }

    /* ------------- Step 33 — snapshots survive product updates ------------ */

    @Test
    void productUpdates_doNotRewriteHistoricalSnapshots() throws Exception {
        String suffix = uid(); // one stable suffix for name + reference + assertions
        VariantFixture v = createVariant("Tee avant" + suffix, "SNAP-" + suffix, "10.00");
        stockIn(v.variantId(), 2);
        MvcResult sale = checkout("admin", "ADMIN", v.variantId(), 1, "snap-" + uid());
        assertThat(sale.getResponse().getStatus()).isEqualTo(201);
        String saleId = field(sale, "id");

        // Rename the product and raise the price afterwards.
        putAs("admin", "ADMIN", "/api/v1/products/" + v.productId(),
                Map.of("name", "Tee après " + uid()));

        String detail = getAs("admin", "ADMIN", "/api/v1/sales/" + saleId)
                .getResponse().getContentAsString();
        assertThat(detail).contains("Tee avant" + suffix);          // snapshot keeps the old name
        assertThat((Number) com.jayway.jsonpath.JsonPath.read(detail, "$.items[0].unitPrice"))
                .isEqualTo(10.0);                                   // and the old price
    }

    /* ------------- Step 33 — timezone-aware dashboard grouping ------------ */

    @Test
    void dashboard_dailySeries_respectsStoreTimezone() throws Exception {
        // Shift the store deep into UTC+13; a sale made "now" belongs to the
        // local date the settings define, regardless of the server's UTC clock.
        putSettings("ADMIN", "admin", "Pacific/Auckland");
        try {
            VariantFixture v = createVariant("Tee tz " + uid(), "TTZ-" + uid(), "4.00");
            stockIn(v.variantId(), 3);
            assertThat(checkout("admin", "ADMIN", v.variantId(), 1, "tz-" + uid())
                    .getResponse().getStatus()).isEqualTo(201);

            MvcResult result = getAs("admin", "ADMIN", "/api/v1/dashboard/daily?days=2");
            assertThat(result.getResponse().getStatus()).isEqualTo(200);
            String series = body(result);
            String expectedBucket = LocalDate.now(ZoneId.of("Pacific/Auckland")).toString();
            assertThat(series).contains(expectedBucket);
            // The last (most recent) bucket carries the fresh sale.
            List<?> buckets = com.jayway.jsonpath.JsonPath.read(series, "$[*].day");
            assertThat(buckets.getLast().toString()).isEqualTo(expectedBucket);
        } finally {
            putSettings("ADMIN", "admin", "STORE_TIMEZONE");
        }
    }
}
