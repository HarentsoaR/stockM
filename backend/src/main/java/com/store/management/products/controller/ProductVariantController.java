package com.store.management.products.controller;

import com.store.management.common.pagination.PageResponse;
import com.store.management.products.dto.VariantCreateRequest;
import com.store.management.products.dto.VariantUpdateRequest;
import com.store.management.products.dto.VariantView;
import com.store.management.products.service.ProductVariantService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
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

/**
 * Variants live under their product (REST nesting). Reads are open to every
 * authenticated role; writes stay in the catalog roles (Step 8).
 */
@RestController
@RequestMapping("/api/v1")
@Tag(name = "variants", description = "Sellable variants of products")
@SecurityRequirement(name = "sessionCookie")
public class ProductVariantController {

    private final ProductVariantService variantService;

    public ProductVariantController(ProductVariantService variantService) {
        this.variantService = variantService;
    }

    @Operation(summary = "List variants of a product (paginated)")
    @GetMapping("/products/{productId}/variants")
    public PageResponse<VariantView> list(
            @PathVariable UUID productId,
            @ParameterObject @PageableDefault(size = 50) Pageable pageable,
            @RequestParam(required = false) Boolean isActive) {
        return variantService.search(pageable, productId, null, null, null, isActive, null);
    }

    @Operation(summary = "Global variant search across products (inventory/sales screens)")
    @GetMapping("/variants")
    public PageResponse<VariantView> search(
            @ParameterObject @PageableDefault(size = 20) Pageable pageable,
            @RequestParam(required = false) UUID productId,
            @RequestParam(required = false) UUID categoryId,
            @RequestParam(required = false) UUID colorId,
            @RequestParam(required = false) UUID sizeId,
            @RequestParam(required = false) Boolean isActive,
            @RequestParam(required = false) String search) {
        return variantService.search(pageable, productId, categoryId, colorId, sizeId, isActive, search);
    }

    @Operation(summary = "Variant detail")
    @GetMapping("/variants/{variantId}")
    public VariantView get(@PathVariable UUID variantId) {
        return variantService.get(variantId);
    }

    @Operation(summary = "Create a variant for a product (stock always starts at 0)")
    @PostMapping("/products/{productId}/variants")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public VariantView create(@PathVariable UUID productId, @Valid @RequestBody VariantCreateRequest request) {
        return variantService.create(productId, request);
    }

    @Operation(summary = "Update a variant (attributes, price, archive)")
    @PutMapping("/variants/{variantId}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public VariantView update(@PathVariable UUID variantId, @Valid @RequestBody VariantUpdateRequest request) {
        return variantService.update(variantId, request);
    }

    @Operation(summary = "Delete a variant (only when it has no stock and no history — archive otherwise)")
    @DeleteMapping("/variants/{variantId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public void delete(@PathVariable UUID variantId) {
        variantService.delete(variantId);
    }
}
