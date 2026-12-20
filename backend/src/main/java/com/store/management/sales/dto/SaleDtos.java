package com.store.management.sales.dto;

import com.store.management.sales.Payment;
import com.store.management.sales.PaymentMethod;
import com.store.management.sales.Sale;
import com.store.management.sales.SaleItem;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Checkout contract (Steps 19-22). The backend is authoritative: the cart
 * carries variant ids + quantities (+ an optional lower unit price); totals
 * are ALWAYS recalculated from the database and never trusted from the
 * client. `idempotencyKey` MUST be reused verbatim on retry.
 */
public final class SaleDtos {

    private SaleDtos() {}

    public record CheckoutItemRequest(
            @NotNull UUID variantId,
            @NotNull @Min(1) @Max(999) Integer quantity,
            /** Optional price override; must not exceed the catalog price. */
            @DecimalMin(value = "0.01")
            @Digits(integer = 10, fraction = 2) BigDecimal unitPrice) {}

    /**
     * @param cashReceived what the customer hands over; required when the
     *        method is CASH (defaults to the computed total), must cover the
     *        total (change is computed server-side). Ignored for CARD.
     * @param paymentReference external reference (terminal slip, transfer id).
     */
    public record CheckoutRequest(
            @NotEmpty @Size(max = 100) List<@Valid CheckoutItemRequest> items,
            /** Defaults to CASH when absent (compatible with Phase 5-7 carts). */
            PaymentMethod paymentMethod,
            @Size(max = 100) String paymentReference,
            @DecimalMin(value = "0.01")
            @Digits(integer = 10, fraction = 2) BigDecimal cashReceived,
            @NotBlank @Size(max = 64) String idempotencyKey) {}

    public record SaleItemView(
            UUID id,
            UUID variantId,
            String productName,
            String reference,
            String categoryName,
            String modelName,
            String color,
            String size,
            int quantity,
            BigDecimal unitPrice,
            BigDecimal discount,
            BigDecimal finalUnitPrice,
            BigDecimal lineTotal) {

        public static SaleItemView from(SaleItem i) {
            return new SaleItemView(
                    i.getId(), i.getVariantId(), i.getProductName(), i.getReference(),
                    i.getCategoryName(), i.getModelName(), i.getColor(), i.getSize(),
                    i.getQuantity(), i.getUnitPrice(), i.getDiscount(),
                    i.getFinalUnitPrice(), i.getLineTotal());
        }
    }

    /** Immutable payment record as seen by clients (Step 22). */
    public record PaymentView(
            UUID id,
            String method,
            BigDecimal amount,
            BigDecimal amountReceived,
            BigDecimal changeDue,
            String reference,
            Instant paidAt) {

        public static PaymentView from(Payment p) {
            return new PaymentView(
                    p.getId(), p.getMethod().name(), p.getAmount(),
                    p.getAmountReceived(), p.getChangeDue(),
                    p.getReference(), p.getPaidAt());
        }
    }

    public record SaleView(
            UUID id,
            String saleNumber,
            UUID cashierId,
            String cashierName,
            String status,
            String paymentMethod,
            String paymentStatus,
            BigDecimal subtotal,
            BigDecimal totalDiscount,
            BigDecimal total,
            Instant createdAt,
            Instant updatedAt,
            UUID cancelledBy,
            Instant cancelledAt,
            String cancelReason,
            List<PaymentView> payments,
            List<SaleItemView> items) {

        public static SaleView from(Sale sale) {
            return new SaleView(
                    sale.getId(),
                    sale.getSaleNumber(),
                    sale.getCashier().getId(),
                    sale.getCashier().getDisplayName() != null
                            ? sale.getCashier().getDisplayName()
                            : sale.getCashier().getUsername(),
                    sale.getStatus().name(),
                    sale.getPaymentMethod().name(),
                    sale.getPaymentStatus(),
                    sale.getSubtotal(),
                    sale.getTotalDiscount(),
                    sale.getTotal(),
                    sale.getCreatedAt(),
                    sale.getUpdatedAt(),
                    sale.getCancelledBy(),
                    sale.getCancelledAt(),
                    sale.getCancelReason(),
                    sale.getPayments().stream().map(PaymentView::from).toList(),
                    sale.getItems().stream().map(SaleItemView::from).toList());
        }
    }

    /**
     * History row (Phase 9): no item lines — hydrating every sale's
     * items just to render a list would be wasteful; /sales/{id}/items
     * provides the detail.
     */
    public record SaleSummaryView(
            UUID id,
            String saleNumber,
            UUID cashierId,
            String cashierName,
            String status,
            String paymentMethod,
            BigDecimal subtotal,
            BigDecimal totalDiscount,
            BigDecimal total,
            Instant createdAt,
            Instant updatedAt) {

        public static SaleSummaryView from(Sale sale) {
            return new SaleSummaryView(
                    sale.getId(),
                    sale.getSaleNumber(),
                    sale.getCashier().getId(),
                    sale.getCashier().getDisplayName() != null
                            ? sale.getCashier().getDisplayName()
                            : sale.getCashier().getUsername(),
                    sale.getStatus().name(),
                    sale.getPaymentMethod().name(),
                    sale.getSubtotal(),
                    sale.getTotalDiscount(),
                    sale.getTotal(),
                    sale.getCreatedAt(),
                    sale.getUpdatedAt());
        }
    }

    /** checkout: `created` distinguishes the new sale (201) from a replay (200). */
    public record SaleResponse(SaleView sale, boolean created) {}

    public record CancelRequest(@NotBlank @Size(max = 500) String reason) {}
}
