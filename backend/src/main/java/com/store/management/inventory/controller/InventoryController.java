package com.store.management.inventory.controller;

import com.store.management.common.pagination.PageResponse;
import com.store.management.inventory.InventoryService;
import com.store.management.inventory.MovementDirection;
import com.store.management.inventory.MovementType;
import com.store.management.inventory.dto.InventoryDtos.AdjustmentRequest;
import com.store.management.inventory.dto.InventoryDtos.InventoryItemView;
import com.store.management.inventory.dto.InventoryDtos.MovementView;
import com.store.management.inventory.dto.InventoryDtos.StockInRequest;
import com.store.management.users.User;
import com.store.management.users.UserRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.UUID;

/**
 * Inventory API (Steps 14-16). Writes: ADMIN / MANAGER / STOCK_MANAGER.
 * Reads: any authenticated user (cashiers browse the inventory too).
 */
@RestController
@RequestMapping("/api/v1/inventory")
@Tag(name = "inventory", description = "Stock-in, adjustments, movements, balances")
@SecurityRequirement(name = "sessionCookie")
public class InventoryController {

    private final InventoryService inventoryService;
    private final UserRepository userRepository;

    public InventoryController(InventoryService inventoryService, UserRepository userRepository) {
        this.inventoryService = inventoryService;
        this.userRepository = userRepository;
    }

    @Operation(summary = "Add stock to a variant (records a movement)")
    @PostMapping("/stock-in")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','STOCK_MANAGER')")
    public MovementView stockIn(@Valid @RequestBody StockInRequest request) {
        return inventoryService.stockIn(request, currentUser());
    }

    @Operation(summary = "Manual adjustment (increase/decrease, reason required)")
    @PostMapping("/adjustments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','STOCK_MANAGER')")
    public MovementView adjust(@Valid @RequestBody AdjustmentRequest request) {
        return inventoryService.adjust(request, currentUser());
    }

    @Operation(summary = "Movement ledger (filters: variant, type, direction, sale, dates)")
    @GetMapping("/movements")
    public PageResponse<MovementView> movements(
            Pageable pageable,
            @RequestParam(required = false) UUID variantId,
            @RequestParam(required = false) MovementType type,
            @RequestParam(required = false) MovementDirection direction,
            @RequestParam(required = false) UUID saleId,
            @RequestParam(required = false)
            @DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE_TIME) Instant dateFrom,
            @RequestParam(required = false)
            @DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE_TIME) Instant dateTo) {
        return inventoryService.movements(pageable, variantId, type, direction, saleId, dateFrom, dateTo);
    }

    @Operation(summary = "Movements of one variant (newest first)")
    @GetMapping("/variants/{variantId}/movements")
    public PageResponse<MovementView> movementsOfVariant(@PathVariable UUID variantId, Pageable pageable) {
        return inventoryService.movementsOfVariant(variantId, pageable);
    }

    @Operation(summary = "Inventory screen rows (search + filters)")
    @GetMapping
    public PageResponse<InventoryItemView> inventory(
            Pageable pageable,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) UUID categoryId,
            @RequestParam(required = false) UUID modelId,
            @RequestParam(required = false) UUID colorId,
            @RequestParam(required = false) UUID sizeId,
            @RequestParam(required = false) String stockStatus,
            @RequestParam(required = false) Boolean includeArchived) {
        return inventoryService.inventory(pageable, search, categoryId, modelId, colorId,
                sizeId, stockStatus, includeArchived);
    }

    @Operation(summary = "Variants below the low-stock threshold (default 5)")
    @GetMapping("/low-stock")
    public PageResponse<InventoryItemView> lowStock(
            Pageable pageable,
            @RequestParam(required = false) Integer threshold) {
        return inventoryService.lowStock(pageable, threshold);
    }

    private User currentUser() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByUsernameIgnoreCase(username)
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.UNAUTHORIZED));
    }
}
