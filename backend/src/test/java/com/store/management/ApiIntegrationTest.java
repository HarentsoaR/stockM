package com.store.management;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integration test (Step 33): migrations on a clean PostgreSQL + auth flows
 * + RBAC + product/variant workflows, sharing one container for speed.
 */
@Testcontainers
@SpringBootTest
@TestPropertySource(properties = {
        "ADMIN_BOOTSTRAP_PASSWORD=test-admin-password-2026"
})
class ApiIntegrationTest {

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

    /* ------------------------------ Auth (Step 7) ---------------------------- */

    @Test
    void login_success_returnsCurrentUser() throws Exception {
        mvc().perform(post("/api/v1/auth/login").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("username", "admin", "password", "test-admin-password-2026"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("admin"))
                .andExpect(jsonPath("$.role").value("ADMIN"));
    }

    @Test
    void login_wrongPassword_returnsGeneric401() throws Exception {
        mvc().perform(post("/api/v1/auth/login").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("username", "admin", "password", "whatever-wrong-123"))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Invalid username or password."));
    }

    @Test
    void protectedEndpoint_withoutSession_returns401Json() throws Exception {
        mvc().perform(get("/api/v1/products"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("UNAUTHENTICATED"));
    }

    /* ------------------------------ RBAC (Step 8) ---------------------------- */

    @Test
    @WithMockUser(username = "caisse1", roles = {"CASHIER"})
    void cashier_readCatalog_allowed_butWriteProducts_denied() throws Exception {
        mvc().perform(get("/api/v1/products")).andExpect(status().isOk());
        mvc().perform(post("/api/v1/products").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("name", "x", "categoryId", UUID.randomUUID(),
                                "modelId", UUID.randomUUID()))))
                .andExpect(status().isForbidden());
    }

    /* --------------------- Products + variants (Steps 10/11) ------------------ */

    @Test
    @WithMockUser(username = "manager", roles = {"MANAGER"})
    void createProduct_andVariant_endToEnd() throws Exception {
        String categoryId = single("UPPER_BODY");
        String modelId = first("$[0].id", "/api/v1/catalog/models?categoryId=" + categoryId);
        String colorId = single("Noir");
        String sizeId = single("M");

        MvcResult productResult = mvc().perform(post("/api/v1/products").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("name", "T-shirt oversize ete",
                                "categoryId", categoryId, "modelId", modelId))))
                .andExpect(status().isCreated()).andReturn();
        String productId = field(productResult, "id");

        mvc().perform(post("/api/v1/products/" + productId + "/variants").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("reference", "TSHIRT-OVERSIZE-NOIR-M",
                                "colorId", colorId, "sizeId", sizeId, "price", 15.50))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.stockQuantity").value(0));

        // cdc §2-e: previous variant has stock 0 → the same reference is legally reusable.
        mvc().perform(post("/api/v1/products/" + productId + "/variants").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("reference", "TSHIRT-OVERSIZE-NOIR-M",
                                "colorId", colorId, "sizeId", sizeId, "price", 16.00))))
                .andExpect(status().isCreated());

        mvc().perform(post("/api/v1/products").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("name", "T-shirt oversize ete",
                                "categoryId", categoryId, "modelId", modelId))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("PRODUCT_NAME_ALREADY_USED"));
    }

    /* ------------------------------- Helpers -------------------------------- */

    private String json(Map<String, Object> body) throws Exception {
        return new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(body);
    }

    private String field(MvcResult result, String name) throws Exception {
        return com.jayway.jsonpath.JsonPath.read(result.getResponse().getContentAsString(), "$." + name);
    }

    private String first(String path, String url) throws Exception {
        return com.jayway.jsonpath.JsonPath.read(
                mvc().perform(get(url)).andReturn().getResponse().getContentAsString(), path);
    }

    /** Reads the id of the first element matching name/label/code in a list endpoint. */
    private String single(String needle) throws Exception {
        String categories = mvc().perform(get("/api/v1/catalog/categories")).andReturn()
                .getResponse().getContentAsString();
        List<?> byCode = com.jayway.jsonpath.JsonPath.read(categories,
                "$[?(@.code == '" + needle + "')].id");
        if (!byCode.isEmpty()) {
            return (String) byCode.get(0);
        }
        String colors = mvc().perform(get("/api/v1/catalog/colors")).andReturn()
                .getResponse().getContentAsString();
        List<?> byName = com.jayway.jsonpath.JsonPath.read(colors,
                "$[?(@.name == '" + needle + "')].id");
        if (!byName.isEmpty()) {
            return (String) byName.get(0);
        }
        String sizes = mvc().perform(get("/api/v1/catalog/sizes?system=CLOTHING")).andReturn()
                .getResponse().getContentAsString();
        List<?> byLabel = com.jayway.jsonpath.JsonPath.read(sizes,
                "$[?(@.label == '" + needle + "')].id");
        return (String) byLabel.get(0);
    }
}
