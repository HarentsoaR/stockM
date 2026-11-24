package com.store.management.inventory.repository;

import com.store.management.inventory.MovementDirection;
import com.store.management.inventory.MovementType;
import com.store.management.inventory.StockMovement;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface StockMovementRepository
        extends JpaRepository<StockMovement, UUID>, JpaSpecificationExecutor<StockMovement> {

    /**
     * Movement listings always carry variant + author (DTO mapping happens
     * outside any session — open-in-view is disabled).
     */
    @Override
    @EntityGraph(attributePaths = {"variant", "variant.product", "createdBy"})
    Page<StockMovement> findAll(Specification<StockMovement> spec, Pageable pageable);

    @EntityGraph(attributePaths = {"variant", "variant.product", "createdBy"})
    List<StockMovement> findBySaleId(UUID saleId);

    /** Guard before hard-deleting a variant: any movement means it has history. */
    boolean existsByVariantId(UUID variantId);

    /** Filter predicates for the movements screens. */
    static Specification<StockMovement> withFilters(
            UUID variantId, MovementType movementType, MovementDirection direction,
            UUID saleId, Instant dateFrom, Instant dateTo) {
        return (root, query, cb) -> {
            var predicate = cb.conjunction();
            if (variantId != null) {
                predicate = cb.and(predicate, cb.equal(root.get("variant").get("id"), variantId));
            }
            if (movementType != null) {
                predicate = cb.and(predicate, cb.equal(root.get("movementType"), movementType));
            }
            if (direction != null) {
                predicate = cb.and(predicate, cb.equal(root.get("direction"), direction));
            }
            if (saleId != null) {
                predicate = cb.and(predicate, cb.equal(root.get("saleId"), saleId));
            }
            if (dateFrom != null) {
                predicate = cb.and(predicate, cb.greaterThanOrEqualTo(root.get("createdAt"), dateFrom));
            }
            if (dateTo != null) {
                predicate = cb.and(predicate, cb.lessThanOrEqualTo(root.get("createdAt"), dateTo));
            }
            return predicate;
        };
    }
}
