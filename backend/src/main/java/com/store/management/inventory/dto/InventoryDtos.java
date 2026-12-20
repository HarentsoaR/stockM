package com.store.management.inventory.dto;

import com.store.management.inventory.MovementType;
import com.store.management.inventory.StockMovement;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Request/response records for the inventory API (Steps 14-16). */
public final class InventoryDtos {

    private InventoryDtos() {}

    /** Stock-in request (Step 14). Type defaults to PURCHASE_ENTRY in the service. */
    public record StockInRequest(
            @NotNull UUID variantId,
            MovementType movementType,
            @NotNull @Min(1) @Max(100_000) Integer quantity,
            @Size(max = 500) String source,
            @Size(max = 500) String note) {}

    /** Manual adjustment request (Step 15) — the reason is mandatory. */
    public record AdjustmentRequest(
            @NotNull UUID variantId,
            @NotNull MovementType movementType,
            @NotNull @Min(1) @Max(100_000) Integer quantity,
            @NotBlank @Size(max = 500) String reason) {}

    public record MovementView(
            UUID id,
            UUID variantId,
            String variantReference,
            String productName,
            String movementType,
            String direction,
            int quantity,
            int resultingQuantity,
            String reason,
            UUID saleId,
            String createdBy,
            Instant createdAt) {

        public static MovementView from(StockMovement m) {
            return new MovementView(
                    m.getId(),
                    m.getVariant().getId(),
                    m.getVariant().getReference(),
                    m.getVariant().getProduct().getName(),
                    m.getMovementType().name(),
                    m.getDirection().name(),
                    m.getQuantity(),
                    m.getResultingQuantity(),
                    m.getReason(),
                    m.getSaleId(),
                    m.getCreatedBy().getDisplayName() != null
                            ? m.getCreatedBy().getDisplayName()
                            : m.getCreatedBy().getUsername(),
                    m.getCreatedAt());
        }
    }

    /** Row of the inventory screen (Step 16): balance + sale-ready data. */
    public record InventoryItemView(
            UUID variantId,
            UUID productId,
            String productName,
            String reference,
            String categoryCode,
            String categoryName,
            UUID modelId,
            String modelName,
            String colorName,
            String sizeLabel,
            String imagePath,
            String variantImagePath,
            BigDecimal price,
            int stockQuantity,
            boolean isActive,
            Instant createdAt,
            Instant updatedAt) {}
}
