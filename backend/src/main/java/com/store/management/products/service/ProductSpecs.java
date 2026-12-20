package com.store.management.products.service;

import com.store.management.products.Product;
import org.springframework.data.jpa.domain.Specification;

import java.util.Collection;
import java.util.UUID;

/** Shared filter predicates for product listings (Step 4 conventions). */
final class ProductSpecs {

    private ProductSpecs() {}

    static Specification<Product> nameLike(String search) {
        return (root, query, cb) -> {
            if (search == null || search.isBlank()) {
                return cb.conjunction();
            }
            return cb.like(cb.lower(root.get("name")), "%" + search.toLowerCase() + "%");
        };
    }

    static Specification<Product> idIn(Collection<UUID> ids) {
        return (root, query, cb) -> ids == null ? cb.conjunction()
                : ids.isEmpty() ? cb.disjunction()
                : root.get("id").in(ids);
    }

    static Specification<Product> categoryId(UUID categoryId) {
        return (root, query, cb) -> categoryId == null ? cb.conjunction()
                : cb.equal(root.get("category").get("id"), categoryId);
    }

    static Specification<Product> modelId(UUID modelId) {
        return (root, query, cb) -> modelId == null ? cb.conjunction()
                : cb.equal(root.get("model").get("id"), modelId);
    }

    static Specification<Product> isActive(Boolean isActive) {
        return (root, query, cb) -> isActive == null ? cb.conjunction()
                : cb.equal(root.get("isActive"), isActive);
    }
}
