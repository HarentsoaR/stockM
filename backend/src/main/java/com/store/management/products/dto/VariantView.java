package com.store.management.products.dto;

import com.store.management.products.ProductVariant;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Item snapshot shape used by both inventory and (later) sales catalog. */
public record VariantView(
        UUID id,
        UUID productId,
        String productName,
        String categoryCode,
        String modelName,
        String color,
        String size,
        String reference,
        BigDecimal price,
        int stockQuantity,
        boolean isActive,
        Instant updatedAt) {

    public static VariantView from(ProductVariant variant) {
        return new VariantView(
                variant.getId(),
                variant.getProduct().getId(),
                variant.getProduct().getName(),
                variant.getProduct().getCategory().getCode(),
                variant.getProduct().getModel().getName(),
                variant.getColor() == null ? null : variant.getColor().getName(),
                variant.getSize() == null ? null : variant.getSize().getLabel(),
                variant.getReference(),
                variant.getPrice(),
                variant.getStockQuantity(),
                variant.isActive(),
                variant.getUpdatedAt());
    }
}
