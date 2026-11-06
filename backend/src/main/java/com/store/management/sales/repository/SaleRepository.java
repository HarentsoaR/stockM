package com.store.management.sales.repository;

import com.store.management.sales.Sale;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Optional;
import java.util.UUID;

public interface SaleRepository extends JpaRepository<Sale, UUID>,
        JpaSpecificationExecutor<Sale> {

    Optional<Sale> findBySaleNumber(String saleNumber);

    Optional<Sale> findByIdempotencyKey(String idempotencyKey);

    /** Sale detail with its frozen lines and settled payments in one query. */
    @EntityGraph(attributePaths = {"items", "cashier", "payments"})
    Optional<Sale> findWithItemsById(UUID id);

    /**
     * History listing (Phase 9): hydrates the cashier only — the summaries
     * carry no item lines by design.
     */
    @EntityGraph(attributePaths = {"cashier"})
    Page<Sale> findAll(Specification<Sale> spec, Pageable pageable);
}
