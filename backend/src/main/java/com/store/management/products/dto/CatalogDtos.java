package com.store.management.products.dto;

import com.store.management.products.Color;
import com.store.management.products.ProductCategory;
import com.store.management.products.ProductModel;
import com.store.management.products.Size;

import java.time.Instant;
import java.util.UUID;

/**
 * Read views for reference data (Step 9). Entities are never serialized
 * directly: {@link ProductModel#category} is a LAZY association and exposing
 * entities would serialize Hibernate proxies (open-in-view is disabled).
 */
public final class CatalogDtos {

    private CatalogDtos() {}

    public record CategoryView(
            UUID id, String code, String name, String description,
            String sizeSystem, boolean allowsColor, boolean isActive,
            Short sortOrder, Instant createdAt, Instant updatedAt) {

        public static CategoryView from(ProductCategory category) {
            return new CategoryView(
                    category.getId(), category.getCode(), category.getName(),
                    category.getDescription(), category.getSizeSystem().name(),
                    category.isAllowsColor(), category.isActive(),
                    category.getSortOrder(), category.getCreatedAt(),
                    category.getUpdatedAt());
        }
    }

    public record ModelView(
            UUID id, UUID categoryId, String categoryName,
            String name, boolean isActive, Instant createdAt, Instant updatedAt) {

        public static ModelView from(ProductModel model) {
            return new ModelView(
                    model.getId(), model.getCategory().getId(),
                    model.getCategory().getName(), model.getName(),
                    model.isActive(), model.getCreatedAt(), model.getUpdatedAt());
        }
    }

    public record ColorView(UUID id, String name, boolean isActive, Instant createdAt, Instant updatedAt) {

        public static ColorView from(Color color) {
            return new ColorView(color.getId(), color.getName(),
                    color.isActive(), color.getCreatedAt(), color.getUpdatedAt());
        }
    }

    public record SizeView(
            UUID id, String system, String label, Short sortOrder,
            boolean isActive, Instant createdAt, Instant updatedAt) {

        public static SizeView from(Size size) {
            return new SizeView(size.getId(), size.getSystem().name(),
                    size.getLabel(), size.getSortOrder(), size.isActive(),
                    size.getCreatedAt(), size.getUpdatedAt());
        }
    }
}
