package com.store.management.products.dto;

import com.store.management.products.Product;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record ProductView(
        UUID id,
        String name,
        String description,
        String imagePath,
        boolean isActive,
        String categoryCode,
        String categoryName,
        UUID modelId,
        String modelName,
        String sizeSystem,
        List<VariantView> variants,
        Instant createdAt,
        Instant updatedAt) {

    public static ProductView from(Product product, List<VariantView> variants) {
        return new ProductView(
                product.getId(),
                product.getName(),
                product.getDescription(),
                product.getImagePath(),
                product.isActive(),
                product.getCategory().getCode(),
                product.getCategory().getName(),
                product.getModel().getId(),
                product.getModel().getName(),
                product.getCategory().getSizeSystem().name(),
                variants,
                product.getCreatedAt(),
                product.getUpdatedAt());
    }
}
