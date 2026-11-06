package com.store.management.products.service;

import com.store.management.products.ProductVariant;
import org.springframework.data.jpa.domain.Specification;

import java.util.Collection;
import java.util.UUID;

/** Shared filter predicates for variant listings (also reused by inventory/sales). */
public final class VariantSpecs {

    private VariantSpecs() {}

    public static Specification<ProductVariant> productId(UUID productId) {
        return (root, query, cb) -> productId == null ? cb.conjunction()
                : cb.equal(root.get("product").get("id"), productId);
    }

    public static Specification<ProductVariant> categoryId(UUID categoryId) {
        return (root, query, cb) -> categoryId == null ? cb.conjunction()
                : cb.equal(root.get("product").get("category").get("id"), categoryId);
    }

    public static Specification<ProductVariant> modelId(UUID modelId) {
        return (root, query, cb) -> modelId == null ? cb.conjunction()
                : cb.equal(root.get("product").get("model").get("id"), modelId);
    }

    public static Specification<ProductVariant> colorId(UUID colorId) {
        return (root, query, cb) -> colorId == null ? cb.conjunction()
                : cb.equal(root.get("color").get("id"), colorId);
    }

    public static Specification<ProductVariant> sizeId(UUID sizeId) {
        return (root, query, cb) -> sizeId == null ? cb.conjunction()
                : cb.equal(root.get("size").get("id"), sizeId);
    }

    public static Specification<ProductVariant> isActive(Boolean isActive) {
        return (root, query, cb) -> isActive == null ? cb.conjunction()
                : cb.equal(root.get("isActive"), isActive);
    }

    /** Variant/entity ids of a checkout or batch load (never trust order). */
    public static Specification<ProductVariant> idIn(Collection<UUID> ids) {
        return (root, query, cb) -> root.get("id").in(ids);
    }

    /** The product must still be sellable (archived products stay hidden). */
    public static Specification<ProductVariant> productActive(Boolean productActive) {
        return (root, query, cb) -> productActive == null ? cb.conjunction()
                : cb.equal(root.get("product").get("isActive"), productActive);
    }

    public static Specification<ProductVariant> stockGreaterThan(int quantity) {
        return (root, query, cb) -> cb.greaterThan(root.get("stockQuantity"), quantity);
    }

    public static Specification<ProductVariant> stockLessThan(int quantity) {
        return (root, query, cb) -> cb.lessThan(root.get("stockQuantity"), quantity);
    }

    /** stock_status filter: IN_STOCK (> 0) or OUT_OF_STOCK (= 0). */
    public static Specification<ProductVariant> stockStatus(String status) {
        return (root, query, cb) -> {
            if (status == null || status.isBlank() || "ALL".equalsIgnoreCase(status)) {
                return cb.conjunction();
            }
            return switch (status.toUpperCase()) {
                case "IN_STOCK" -> cb.greaterThan(root.get("stockQuantity"), 0);
                case "OUT_OF_STOCK" -> cb.equal(root.get("stockQuantity"), 0);
                default -> cb.conjunction(); // unknown value ignored (documented behavior)
            };
        };
    }

    public static Specification<ProductVariant> nameOrReferenceLike(String search) {
        return (root, query, cb) -> {
            if (search == null || search.isBlank()) {
                return cb.conjunction();
            }
            String pattern = "%" + search.toLowerCase() + "%";
            return cb.or(
                    cb.like(cb.lower(root.get("reference")), pattern),
                    cb.like(cb.lower(root.get("product").get("name")), pattern));
        };
    }
}
