package com.store.management.sales.repository;

import com.store.management.sales.Sale;
import com.store.management.sales.SaleStatus;
import com.store.management.sales.PaymentMethod;
import org.springframework.data.jpa.domain.Specification;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collection;
import java.util.UUID;

/**
 * History filters (Step 24, Phase 9). All predicates are AND-composed;
 * every parameter is optional.
 */
public final class SaleSpecs {

    private SaleSpecs() {}

    public static Specification<Sale> all() {
        return (root, query, cb) -> cb.conjunction();
    }

    public static Specification<Sale> idIn(Collection<UUID> ids) {
        return (root, query, cb) -> ids == null ? cb.conjunction()
                : ids.isEmpty() ? cb.disjunction()
                : root.get("id").in(ids);
    }

    public static Specification<Sale> saleNumberLike(String saleNumber) {
        return (root, query, cb) -> saleNumber == null || saleNumber.isBlank()
                ? cb.conjunction()
                : cb.like(cb.lower(root.get("saleNumber")),
                          "%" + saleNumber.toLowerCase() + "%");
    }

    public static Specification<Sale> createdAtFrom(Instant from) {
        return (root, query, cb) -> from == null
                ? cb.conjunction() : cb.greaterThanOrEqualTo(root.get("createdAt"), from);
    }

    public static Specification<Sale> createdAtTo(Instant to) {
        return (root, query, cb) -> to == null
                ? cb.conjunction() : cb.lessThanOrEqualTo(root.get("createdAt"), to);
    }

    public static Specification<Sale> cashierId(UUID cashierId) {
        return (root, query, cb) -> cashierId == null
                ? cb.conjunction() : cb.equal(root.get("cashier").get("id"), cashierId);
    }

    public static Specification<Sale> paymentMethod(PaymentMethod method) {
        return (root, query, cb) -> method == null
                ? cb.conjunction() : cb.equal(root.get("paymentMethod"), method);
    }

    public static Specification<Sale> status(SaleStatus status) {
        return (root, query, cb) -> status == null
                ? cb.conjunction() : cb.equal(root.get("status"), status);
    }

    public static Specification<Sale> minTotal(BigDecimal minTotal) {
        return (root, query, cb) -> minTotal == null
                ? cb.conjunction() : cb.greaterThanOrEqualTo(root.get("total"), minTotal);
    }

    public static Specification<Sale> maxTotal(BigDecimal maxTotal) {
        return (root, query, cb) -> maxTotal == null
                ? cb.conjunction() : cb.lessThanOrEqualTo(root.get("total"), maxTotal);
    }
}
