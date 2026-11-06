package com.store.management.products.repository;

import com.store.management.products.ProductVariant;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProductVariantRepository
        extends JpaRepository<ProductVariant, UUID>, JpaSpecificationExecutor<ProductVariant> {

    /**
     * Service-level duplicates check — the partial DB index covers the same
     * rule for stock > 0 ("live" variants, cdc §2-e).
     */
    boolean existsByReferenceIgnoreCaseAndStockQuantityGreaterThan(String reference, int stockQuantity);

    boolean existsByReferenceIgnoreCaseAndStockQuantityGreaterThanAndIdNot(
            String reference, int stockQuantity, UUID id);

    Optional<ProductVariant> findFirstByReferenceIgnoreCase(String reference);

    @EntityGraph(attributePaths = {"product", "product.category", "product.model", "color", "size"})
    Optional<ProductVariant> findWithRelationsById(UUID id);

    /**
     * Paged listings with all display relations eager-fetched (inventory,
     * sale catalog, global variant search). DTO mapping happens outside any
     * session; without the graph each row would trigger extra lazy selects.
     */
    @Override
    @EntityGraph(attributePaths = {"product", "product.category", "product.model", "color", "size"})
    Page<ProductVariant> findAll(Specification<ProductVariant> spec, Pageable pageable);

    /**
     * Batch load for checkout (Step 20): every requested variant in one
     * query with its relations — no N+1 on the critical transaction.
     */
    @Override
    @EntityGraph(attributePaths = {"product", "product.category", "product.model", "color", "size"})
    List<ProductVariant> findAll(Specification<ProductVariant> spec);

    /** Aggregates for product summary lists (variant count, total stock, price range). */
    @Query("""
            select v.product.id as productId,
                   count(v) as variantCount,
                   coalesce(sum(v.stockQuantity), 0) as totalStock,
                   min(v.price) as minPrice,
                   max(v.price) as maxPrice
            from ProductVariant v
            where v.product.id in :productIds
            group by v.product.id
            """)
    List<ProductStockAggregate> aggregateByProductIds(@Param("productIds") Collection<UUID> productIds);

    interface ProductStockAggregate {
        UUID getProductId();

        long getVariantCount();

        long getTotalStock();

        java.math.BigDecimal getMinPrice();

        java.math.BigDecimal getMaxPrice();
    }
}
