package com.store.management.products.dto;

/** Summary row for list screens (inventory-ready aggregates). */
public record ProductSummaryView(
        java.util.UUID id,
        String name,
        boolean isActive,
        String categoryCode,
        String categoryName,
        String modelName,
        long variantCount,
        long totalStock,
        java.math.BigDecimal minPrice,
        java.math.BigDecimal maxPrice,
        java.time.Instant createdAt,
        java.time.Instant updatedAt) {
}
