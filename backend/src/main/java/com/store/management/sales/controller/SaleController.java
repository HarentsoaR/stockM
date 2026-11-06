package com.store.management.sales.controller;

import com.store.management.common.pagination.PageResponse;
import com.store.management.inventory.dto.InventoryDtos.InventoryItemView;
import com.store.management.sales.ReceiptService;
import com.store.management.sales.SaleService;
import com.store.management.sales.PaymentMethod;
import com.store.management.sales.SaleStatus;
import com.store.management.sales.dto.SaleDtos.CancelRequest;
import com.store.management.sales.dto.SaleDtos.CheckoutRequest;
import com.store.management.sales.dto.SaleDtos.SaleItemView;
import com.store.management.sales.dto.SaleDtos.SaleResponse;
import com.store.management.sales.dto.SaleDtos.SaleSummaryView;
import com.store.management.sales.dto.SaleDtos.SaleView;
import com.store.management.users.User;
import com.store.management.users.UserRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Sales API (Steps 18-22, Phase 9 receipt). Checkout is open to CASHIER and
 * above; the backend owns pricing, stock and settlement (the frontend cart
 * is only a draft).
 */
@RestController
@RequestMapping("/api/v1/sales")
@Tag(name = "sales", description = "Checkout, sale detail, cancellation, history, receipts, POS catalog")
@SecurityRequirement(name = "sessionCookie")
public class SaleController {

    private final SaleService saleService;
    private final ReceiptService receiptService;
    private final UserRepository userRepository;

    public SaleController(SaleService saleService, ReceiptService receiptService,
                          UserRepository userRepository) {
        this.saleService = saleService;
        this.receiptService = receiptService;
        this.userRepository = userRepository;
    }

    @Operation(summary = "POS catalog: active variants with stock > 0")
    @GetMapping("/catalog")
    public PageResponse<InventoryItemView> catalog(
            Pageable pageable,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) UUID categoryId,
            @RequestParam(required = false) UUID modelId,
            @RequestParam(required = false) UUID colorId,
            @RequestParam(required = false) UUID sizeId) {
        return saleService.catalog(pageable, search, categoryId, modelId, colorId, sizeId);
    }

    @Operation(summary = "Confirm checkout (atomic sale + stock deduction). "
            + "Reusing the same idempotencyKey returns the original sale (200).")
    @PostMapping("/checkout")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','CASHIER')")
    public ResponseEntity<SaleView> checkout(@Valid @RequestBody CheckoutRequest request) {
        SaleResponse response = saleService.checkout(request, currentUser());
        return response.created()
                ? ResponseEntity.status(HttpStatus.CREATED).body(response.sale())
                : ResponseEntity.ok(response.sale());
    }

    @Operation(summary = "Full sale detail with frozen snapshots")
    @GetMapping("/{saleId}")
    public SaleView get(@PathVariable UUID saleId) {
        return saleService.get(saleId, currentUser());
    }

    @Operation(summary = "Sale history: filtered, paginated summaries (no item lines)")
    @GetMapping
    public PageResponse<SaleSummaryView> history(
            Pageable pageable,
            @RequestParam(required = false) String saleNumberLike,
            @RequestParam(required = false) Instant dateFrom,
            @RequestParam(required = false) Instant dateTo,
            @RequestParam(required = false) UUID cashierId,
            @RequestParam(required = false) PaymentMethod paymentMethod,
            @RequestParam(required = false) SaleStatus status,
            @RequestParam(required = false) BigDecimal minTotal,
            @RequestParam(required = false) BigDecimal maxTotal) {
        return saleService.history(pageable, saleNumberLike, dateFrom, dateTo,
                cashierId, paymentMethod, status, minTotal, maxTotal, currentUser());
    }

    @Operation(summary = "Item lines of one sale")
    @GetMapping("/{saleId}/items")
    public List<SaleItemView> items(@PathVariable UUID saleId) {
        return saleService.items(saleId, currentUser());
    }

    @Operation(summary = "A6 receipt PDF (regenerated lazily from immutable snapshots)")
    @GetMapping("/{saleId}/receipt")
    public ResponseEntity<byte[]> receipt(@PathVariable UUID saleId) {
        User actor = currentUser();
        // RBAC = the sale read rule; existence is checked in the same call.
        var sale = saleService.requireReadableSale(saleId, actor);
        java.nio.file.Path file = receiptService.existingFile(saleId);
        if (file == null) {
            // Regenerate from the immutable snapshots (post-commit, retry-safe).
            receiptService.generate(sale);
        }
        byte[] pdf;
        try {
            pdf = receiptService.read(saleId);
        } catch (java.io.IOException e) {
            throw new com.store.management.common.exception.ApiException(
                    "RECEIPT_UNAVAILABLE", HttpStatus.SERVICE_UNAVAILABLE,
                    "The receipt file could not be produced. Try again.") {};
        }
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header("Content-Disposition",
                        "attachment; filename=\"receipt-" + saleId + ".pdf\"")
                .body(pdf);
    }

    @Operation(summary = "Cancel a COMPLETED sale (restocks items, audit trail kept)")
    @PostMapping("/{saleId}/cancel")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public SaleView cancel(@PathVariable UUID saleId, @Valid @RequestBody CancelRequest request) {
        return saleService.cancel(saleId, request, currentUser());
    }

    private User currentUser() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByUsernameIgnoreCase(username)
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.UNAUTHORIZED));
    }
}
