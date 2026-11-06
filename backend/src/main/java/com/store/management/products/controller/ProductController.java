package com.store.management.products.controller;

import com.store.management.common.pagination.PageResponse;
import com.store.management.products.dto.ProductCreateRequest;
import com.store.management.products.dto.ProductStatusRequest;
import com.store.management.products.dto.ProductSummaryView;
import com.store.management.products.dto.ProductUpdateRequest;
import com.store.management.products.dto.ProductView;
import com.store.management.products.service.ProductService;
import com.store.management.security.SecurityConfig;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/products")
@Tag(name = "products", description = "Product catalog (designs + variants)")
@SecurityRequirement(name = "sessionCookie")
public class ProductController {

    private final ProductService productService;

    public ProductController(ProductService productService) {
        this.productService = productService;
    }

    /**
     * Paginated product list with server-side search + filters.
     * Params: search, categoryId, modelId, isActive, page, size, sort.
     */
    @Operation(summary = "List products (paginated, searchable, filterable)")
    @GetMapping
    public PageResponse<ProductSummaryView> list(
            @ParameterObject @PageableDefault(size = 20) Pageable pageable,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) UUID categoryId,
            @RequestParam(required = false) UUID modelId,
            @RequestParam(required = false) Boolean isActive) {
        return productService.search(pageable, search, categoryId, modelId, isActive);
    }

    @Operation(summary = "Product detail with all variants and current stock")
    @GetMapping("/{productId}")
    public ProductView get(@PathVariable UUID productId) {
        return productService.get(productId);
    }

    @Operation(summary = "Create a product (design)")
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','STOCK_MANAGER')")
    public ProductView create(@Valid @RequestBody ProductCreateRequest request) {
        return productService.create(request);
    }

    @Operation(summary = "Update product attributes")
    @PutMapping("/{productId}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','STOCK_MANAGER')")
    public ProductView update(@PathVariable UUID productId, @Valid @RequestBody ProductUpdateRequest request) {
        return productService.update(productId, request);
    }

    /** Archival = the only deletion (soft, spec §5). */
    @Operation(summary = "Archive / reactivate a product")
    @PatchMapping("/{productId}/status")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','STOCK_MANAGER')")
    public ProductView setStatus(@PathVariable UUID productId, @RequestBody ProductStatusRequest request) {
        return productService.setStatus(productId, request.isActive());
    }
}
