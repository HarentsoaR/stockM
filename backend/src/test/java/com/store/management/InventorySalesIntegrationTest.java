package com.store.management;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integration tests: Phases 5-7 — images (Step 12), inventory (Steps 13-16),
 * checkout atomicity / idempotency / cancellation (Steps 17-21). The most
 * critical backend guarantees are proven here against a real PostgreSQL:
 * no oversell, no sale without stock deduction, no double sale on retry.
 */
@Testcontainers
@SpringBootTest
@TestPropertySource(properties = {
        "ADMIN_BOOTSTRAP_PASSWORD=test-admin-password-2026"
})
class InventorySalesIntegrationTest {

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

    /** UTF-8 body of the response (the JDK charset lookup cannot fail here). */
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

    /** JSON numbers arrive as Double/Integer via JsonPath — compare with scale. */
    private java.math.BigDecimal money(MvcResult result, String path) {
        Object value = com.jayway.jsonpath.JsonPath.read(body(result), "$." + path);
        return new java.math.BigDecimal(String.valueOf(value));
    }

    private int intOf(MvcResult result, String path) {
        Object value = com.jayway.jsonpath.JsonPath.read(body(result), "$." + path);
        return ((Number) value).intValue();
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

    /** Creates a product + sellable variant (stock 0) through the API, as admin. */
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

    /** Creates a real cashier from the API (DB-backed for object-level tests). */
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

    private MvcResult checkout(String username, UUID variantId, int quantity, String key)
            throws Exception {
        return postAs(username, "ADMIN".equals(username) ? "ADMIN" : "CASHIER", "/api/v1/sales/checkout",
                Map.of("idempotencyKey", key,
                        "items", List.of(Map.of("variantId", variantId.toString(), "quantity", quantity))));
    }

    private int stockOf(String reference) throws Exception {
        MvcResult inventory = getAs("admin", "ADMIN", "/api/v1/inventory?search=" + reference);
        return Integer.parseInt(field(inventory, "items[0].stockQuantity"));
    }

    /* --------------------------- Inventory (13-16) ----------------------- */

    @Test
    void stockIn_recordsMovement_andUpdatesBalance() throws Exception {
        VariantFixture v = createVariant("Tee stockin " + uid(), "TSTK-" + uid(), "12.00");

        MvcResult stockIn = postAs("admin", "ADMIN", "/api/v1/inventory/stock-in", Map.of(
                "variantId", v.variantId().toString(), "quantity", 5, "source", "Fournisseur test"));
        assertThat(stockIn.getResponse().getStatus()).isEqualTo(201);
        assertThat(field(stockIn, "movementType")).isEqualTo("PURCHASE_ENTRY");
        assertThat(field(stockIn, "direction")).isEqualTo("IN");
        assertThat(money(stockIn, "resultingQuantity")).isEqualByComparingTo("5");

        String movements = getAs("admin", "ADMIN", "/api/v1/inventory/variants/" + v.variantId() + "/movements")
                .getResponse().getContentAsString();
        assertThat(movements).contains("PURCHASE_ENTRY");
        assertThat(stockOf(v.reference())).isEqualTo(5);
    }

    @Test
    void manualAdjustment_belowZero_rejectedAndNothingRecorded() throws Exception {
        VariantFixture v = createVariant("Tee neg " + uid(), "TNEG-" + uid(), "8.00");
        stockIn(v.variantId(), 2);

        MvcResult adjustment = postAs("admin", "ADMIN", "/api/v1/inventory/adjustments", Map.of(
                "variantId", v.variantId().toString(),
                "movementType", "MANUAL_DECREASE",
                "quantity", 5,
                "reason", "Erreur inventaire"));
        assertThat(adjustment.getResponse().getStatus()).isEqualTo(409);
        assertThat(field(adjustment, "errorCode")).isEqualTo("STOCK_INSUFFICIENT");

        String movements = getAs("admin", "ADMIN", "/api/v1/inventory/variants/" + v.variantId() + "/movements")
                .getResponse().getContentAsString();
        int movementCount = (int) com.jayway.jsonpath.JsonPath.read(movements, "$.items.size()");
        assertThat(movementCount).isEqualTo(1); // only the stock-in
        assertThat(stockOf(v.reference())).isEqualTo(2);
    }

    /* -------------------------- Checkout (19-20) ------------------------- */

    @Test
    void checkout_snapshotsTotals_deductsStock_recordsSaleMovements() throws Exception {
        VariantFixture v = createVariant("Tee checkout " + uid(), "TCKO-" + uid(), "10.00");
        stockIn(v.variantId(), 5);

        MvcResult checkout = mvc().perform(post("/api/v1/sales/checkout")
                        .with(user("admin").roles("ADMIN")).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "idempotencyKey", "key-" + uid(),
                                "paymentMethod", "CASH",
                                "items", List.of(Map.of(
                                        "variantId", v.variantId().toString(),
                                        "quantity", 2,
                                        "unitPrice", 9.0))))))
                .andReturn();
        assertThat(checkout.getResponse().getStatus()).isEqualTo(201);
        assertThat(money(checkout, "subtotal")).isEqualByComparingTo("20.00");
        assertThat(money(checkout, "totalDiscount")).isEqualByComparingTo("2.00");
        assertThat(money(checkout, "total")).isEqualByComparingTo("18.00");
        assertThat(field(checkout, "items[0].reference")).isEqualTo(v.reference());
        assertThat(money(checkout, "items[0].unitPrice")).isEqualByComparingTo("10.00");
        assertThat(money(checkout, "items[0].finalUnitPrice")).isEqualByComparingTo("9.00");
        assertThat(money(checkout, "items[0].lineTotal")).isEqualByComparingTo("18.00");
        assertThat(field(checkout, "items[0].categoryName")).isEqualTo("Haut du corps");

        assertThat(stockOf(v.reference())).isEqualTo(3);
        String saleMovements = getAs("admin", "ADMIN",
                "/api/v1/inventory/movements?variantId=" + v.variantId() + "&type=SALE")
                .getResponse().getContentAsString();
        assertThat(saleMovements).contains("SALE").contains("OUT").contains("resultingQuantity\":3");
    }

    @Test
    void checkout_priceAboveList_rejected_stateUnchanged() throws Exception {
        VariantFixture v = createVariant("Tee price " + uid(), "TPRC-" + uid(), "10.00");
        stockIn(v.variantId(), 5);

        MvcResult checkout = postAs("admin", "ADMIN", "/api/v1/sales/checkout", Map.of(
                "idempotencyKey", "key-" + uid(),
                "items", List.of(Map.of(
                        "variantId", v.variantId().toString(),
                        "quantity", 1,
                        "unitPrice", 12.0))));
        assertThat(checkout.getResponse().getStatus()).isEqualTo(409);
        assertThat(field(checkout, "errorCode")).isEqualTo("PRICE_OVERRIDE_INVALID");
        assertThat(stockOf(v.reference())).isEqualTo(5);
    }

    @Test
    void checkout_insufficientStock_rollsBackEverything() throws Exception {
        VariantFixture v = createVariant("Tee over " + uid(), "TOVR-" + uid(), "10.00");
        stockIn(v.variantId(), 3);

        MvcResult checkout = checkout("admin", v.variantId(), 4, "key-" + uid());
        assertThat(checkout.getResponse().getStatus()).isEqualTo(409);
        assertThat(field(checkout, "errorCode")).isEqualTo("STOCK_CHANGED_WHILE_CHECKOUT");

        // No sale persisted, no deduction, no urgent movement.
        assertThat(stockOf(v.reference())).isEqualTo(3);
        String sales = getAs("admin", "ADMIN", "/api/v1/inventory/movements?variantId=" + v.variantId())
                .getResponse().getContentAsString();
        assertThat((int) com.jayway.jsonpath.JsonPath.read(sales, "$.items.size()")).isEqualTo(1);
    }

    @Test
    void checkout_replay_sameIdempotencyKey_returnsOriginalSale() throws Exception {
        VariantFixture v = createVariant("Tee idem " + uid(), "TIDM-" + uid(), "10.00");
        stockIn(v.variantId(), 5);

        Map<String, Object> body = Map.of(
                "idempotencyKey", "key-" + uid(),
                "items", List.of(Map.of("variantId", v.variantId().toString(), "quantity", 2)));
        MvcResult first = postAs("admin", "ADMIN", "/api/v1/sales/checkout", body);
        assertThat(first.getResponse().getStatus()).isEqualTo(201);
        String saleId = field(first, "id");

        MvcResult retry = postAs("admin", "ADMIN", "/api/v1/sales/checkout", body);
        assertThat(retry.getResponse().getStatus()).isEqualTo(200);
        assertThat(field(retry, "id")).isEqualTo(saleId);
        assertThat(stockOf(v.reference())).isEqualTo(3); // deducted exactly once
    }

    @Test
    void checkout_twoConcurrentCashiersOnLastItem_exactlyOneWins() throws Exception {
        VariantFixture v = createVariant("Tee race " + uid(), "TRCE-" + uid(), "10.00");
        stockIn(v.variantId(), 1);

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch go = new CountDownLatch(1);
        List<java.util.concurrent.Callable<Integer>> jobs = IntStream.range(0, 2)
                .mapToObj(i -> (java.util.concurrent.Callable<Integer>) () -> {
                    go.await();
                    return mvc().perform(post("/api/v1/sales/checkout")
                                    .with(user("admin").roles("ADMIN")).with(csrf())
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(json(Map.of(
                                            "idempotencyKey", "race-" + uid() + "-" + i,
                                            "items", List.of(Map.of(
                                                    "variantId", v.variantId().toString(),
                                                    "quantity", 1))))))
                            .andReturn().getResponse().getStatus();
                })
                .toList();
        // Release BOTH workers first — invokeAll() blocks until completion,
        // so the latch must be open before submission (test-side deadlock).
        go.countDown();
        List<Future<Integer>> results = pool.invokeAll(jobs);
        pool.shutdown();
        List<Integer> codes = results.stream().map(f -> {
            try {
                return f.get();
            } catch (Exception e) {
                return -1;
            }
        }).collect(Collectors.toList());
        assertThat(codes).containsExactlyInAnyOrder(201, 409); // no oversell, no duplicate
        assertThat(stockOf(v.reference())).isEqualTo(0);
    }

    /* ------------------------ Cancellation (Step 21) --------------------- */

    @Test
    void cancel_restocksItems_andSecondCancelBlocked() throws Exception {
        VariantFixture v = createVariant("Tee cancel " + uid(), "TCXL-" + uid(), "10.00");
        stockIn(v.variantId(), 5);
        MvcResult checkout = checkout("admin", v.variantId(), 2, "key-" + uid());
        assertThat(checkout.getResponse().getStatus()).isEqualTo(201);
        String saleId = field(checkout, "id");

        MvcResult cancellation = postAs("admin", "ADMIN", "/api/v1/sales/" + saleId + "/cancel",
                Map.of("reason", "Retour immediat"));
        assertThat(cancellation.getResponse().getStatus()).isEqualTo(200);
        assertThat(field(cancellation, "status")).isEqualTo("CANCELLED");
        assertThat(stockOf(v.reference())).isEqualTo(5);

        String movements = getAs("admin", "ADMIN",
                "/api/v1/inventory/movements?variantId=" + v.variantId() + "&type=CUSTOMER_RETURN")
                .getResponse().getContentAsString();
        assertThat(movements).contains("CUSTOMER_RETURN").contains("Restock after cancellation");

        MvcResult second = postAs("admin", "ADMIN", "/api/v1/sales/" + saleId + "/cancel",
                Map.of("reason", "doublon"));
        assertThat(second.getResponse().getStatus()).isEqualTo(409);
        assertThat(field(second, "errorCode")).isEqualTo("ALREADY_CANCELLED");
    }

    /* ------------------------------- RBAC -------------------------------- */

    @Test
    void cashier_canCheckoutAndReadOwnSale_butCannotCancelNorSeeOtherSales() throws Exception {
        String usernameA = "vendeur-" + uid();
        String usernameB = "vendeur-" + uid();
        createCashier(usernameA);
        createCashier(usernameB);
        VariantFixture v = createVariant("Tee rbc " + uid(), "TRBC-" + uid(), "10.00");
        stockIn(v.variantId(), 2);

        // Cashier: stock-in → 403 (@PreAuthorize, DB user not even needed).
        mvc().perform(post("/api/v1/inventory/stock-in").with(user("nobody").roles("CASHIER")).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("variantId", v.variantId().toString(), "quantity", 1))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("ACCESS_DENIED"));

        // Real cashier checks out, then reads OWN sale.
        MvcResult own = checkout(usernameA, v.variantId(), 1, "key-" + uid());
        assertThat(own.getResponse().getStatus()).isEqualTo(201);
        String saleId = field(own, "id");

        mvc().perform(get("/api/v1/sales/" + saleId).with(user(usernameA).roles("CASHIER")))
                .andExpect(status().isOk());

        // Another cashier gets 403 (object-level rule, deny-by-default).
        mvc().perform(get("/api/v1/sales/" + saleId).with(user(usernameB).roles("CASHIER")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("ACCESS_DENIED"));

        // Cancellation is limited to ADMIN / MANAGER.
        mvc().perform(post("/api/v1/sales/" + saleId + "/cancel")
                        .with(user(usernameA).roles("CASHIER")).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("reason", "tentative caissier"))))
                .andExpect(status().isForbidden());
    }

    /* ------------------------ POS catalog (Step 18) ---------------------- */

    @Test
    void saleCatalog_listsOnlyVariantsWithStock() throws Exception {
        VariantFixture empty = createVariant("Tee catnull " + uid(), "TCAT-" + uid(), "10.00");
        VariantFixture stocked = createVariant("Tee catfull " + uid(), "TCAT-" + uid(), "11.00");
        stockIn(stocked.variantId(), 4);

        String body = getAs("admin", "ADMIN", "/api/v1/sales/catalog?size=200")
                .getResponse().getContentAsString();
        List<String> references = com.jayway.jsonpath.JsonPath.read(body, "$.items[*].reference");
        assertThat(references).contains(stocked.reference()).doesNotContain(empty.reference());
    }

    /* --------------------------- Images (Step 12) ------------------------ */

    /** Minimal-but-valid 1x1 PNG: signature + IHDR + IDAT + IEND with CRCs. */
    private static final byte[] TINY_PNG = new byte[]{
            (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, // PNG signature
            0, 0, 0, 13, 'I', 'H', 'D', 'R', // IHDR length + type
            0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, // 1x1, bit depth 8, RGBA
            (byte) 0x1F, 0x15, (byte) 0xC4, (byte) 0x89, // IHDR CRC
            0, 0, 0, 10, 'I', 'D', 'A', 'T', // IDAT length + type
            (byte) 0x78, (byte) 0x9c, 0x63, 0, 1, 0, 0, 5, 0, 1, // zlib data for 1 row
            (byte) 0x0D, 0x0A, 0x2D, (byte) 0xB4, // IDAT CRC
            0, 0, 0, 0, 'I', 'E', 'N', 'D', // IEND
            (byte) 0xAE, 0x42, 0x60, (byte) 0x82 // IEND CRC
    };

    @Test
    void image_uploadServeDelete_andRejectNonImages() throws Exception {
        VariantFixture v = createVariant("Tee image " + uid(), "TIMG-" + uid(), "10.00");
        String url = "/api/v1/products/" + v.productId() + "/image";

        // Executable-looking garbage (magic bytes mismatch) → 415
        mvc().perform(multipart(url).file(new MockMultipartFile(
                        "file", "payload.png", "image/png", "MZ not an image".getBytes()))
                        .with(user("admin").roles("ADMIN")).with(csrf()))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.errorCode").value("IMAGE_TYPE_NOT_SUPPORTED"));

        // Valid PNG upload → relative stored path
        MvcResult upload = mvc().perform(multipart(url).file(new MockMultipartFile(
                        "file", "whatever-name.png", "image/png", TINY_PNG))
                        .with(user("admin").roles("ADMIN")).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.imagePath").isNotEmpty())
                .andReturn();
        String imagePath = field(upload, "imagePath");
        assertThat(imagePath).startsWith("images/stock/").endsWith(".png");

        // Serving with the session cookie (browser <img> tag) — image/png bytes.
        mvc().perform(get(url).with(user("admin").roles("ADMIN")))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_PNG));

        // Delete is idempotent → 204 twice, then GET → 404.
        mvc().perform(MockMvcRequestBuilders.delete(url).with(user("admin").roles("ADMIN")).with(csrf()))
                .andExpect(status().isNoContent());
        mvc().perform(MockMvcRequestBuilders.delete(url).with(user("admin").roles("ADMIN")).with(csrf()))
                .andExpect(status().isNoContent());
        mvc().perform(get(url).with(user("admin").roles("ADMIN")))
                .andExpect(status().isNotFound());
    }

    @Test
    void variantImage_uploadServeDelete_andInventoryExposesIt() throws Exception {
        VariantFixture v = createVariant("Tee couleur " + uid(), "TVAR-" + uid(), "10.00");
        String url = "/api/v1/variants/" + v.variantId() + "/image";

        // Valid PNG upload as a catalog writer → relative stored path.
        MvcResult upload = mvc().perform(multipart(url).file(new MockMultipartFile(
                        "file", "rose.png", "image/png", TINY_PNG))
                        .with(user("admin").roles("ADMIN")).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.imagePath").isNotEmpty())
                .andReturn();
        String imagePath = field(upload, "imagePath");
        assertThat(imagePath).startsWith("images/stock/").endsWith(".png");

        // Read is open to every authenticated role; the inventory row exposes
        // the variant path separately from the product fallback.
        mvc().perform(get(url).with(user("cashier").roles("CASHIER")))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_PNG));
        mvc().perform(get("/api/v1/inventory").param("search", v.reference())
                        .with(user("admin").roles("ADMIN")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].variantImagePath").value(imagePath));

        // Cashiers cannot write the picture.
        mvc().perform(multipart(url).file(new MockMultipartFile(
                        "file", "cashier.png", "image/png", TINY_PNG))
                        .with(user("cashier").roles("CASHIER")).with(csrf()))
                .andExpect(status().isForbidden());

        // Delete is idempotent → 204 twice, then GET → 404.
        mvc().perform(MockMvcRequestBuilders.delete(url).with(user("admin").roles("ADMIN")).with(csrf()))
                .andExpect(status().isNoContent());
        mvc().perform(MockMvcRequestBuilders.delete(url).with(user("admin").roles("ADMIN")).with(csrf()))
                .andExpect(status().isNoContent());
        mvc().perform(get(url).with(user("admin").roles("ADMIN")))
                .andExpect(status().isNotFound());
    }
}
