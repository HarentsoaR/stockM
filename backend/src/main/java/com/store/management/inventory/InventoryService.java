package com.store.management.inventory;

import com.store.management.common.exception.BusinessException;
import com.store.management.common.exception.ResourceNotFoundException;
import com.store.management.common.pagination.PageResponse;
import com.store.management.common.pagination.PageUtils;
import com.store.management.common.search.IndexedSearchService;
import com.store.management.inventory.dto.InventoryDtos.AdjustmentRequest;
import com.store.management.inventory.dto.InventoryDtos.InventoryItemView;
import com.store.management.inventory.dto.InventoryDtos.MovementView;
import com.store.management.inventory.dto.InventoryDtos.StockInRequest;
import com.store.management.inventory.repository.StockMovementRepository;
import com.store.management.products.Product;
import com.store.management.products.ProductVariant;
import com.store.management.products.repository.ProductVariantRepository;
import com.store.management.products.service.VariantSpecs;
import com.store.management.users.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Inventory operations (Steps 14-16).
 *
 * <p><b>Concurrency (Hard Rule 5):</b> the balance is never read-then-written.
 * Each adjustment runs one atomic conditional statement:
 * <pre>UPDATE product_variants SET stock_quantity = stock_quantity + ?
 *       WHERE id = ? AND stock_quantity + ? &gt;= 0 RETURNING stock_quantity</pre>
 * Two concurrent operations on the same variant serialize on the row lock;
 * zero affected rows means the operation would go negative → HTTP 409.
 *
 * <p><b>Auditing:</b> every successful balance change inserts a movement row
 * with the resulting balance, in the same transaction.
 */
@Service
public class InventoryService {

    private static final Logger log = LoggerFactory.getLogger(InventoryService.class);

    private final StockMovementRepository movementRepository;
    private final ProductVariantRepository variantRepository;
    private final JdbcTemplate jdbc;
    private final int defaultLowStockThreshold;
    private final com.store.management.settings.SettingsService settingsService;
    private final IndexedSearchService indexedSearch;

    public InventoryService(StockMovementRepository movementRepository,
                            ProductVariantRepository variantRepository,
                            JdbcTemplate jdbc,
                            org.springframework.core.env.Environment env,
                            com.store.management.settings.SettingsService settingsService,
                            IndexedSearchService indexedSearch) {
        this.movementRepository = movementRepository;
        this.variantRepository = variantRepository;
        this.jdbc = jdbc;
        this.defaultLowStockThreshold = env.getProperty("app.inventory.low-stock-threshold", Integer.class, 5);
        this.settingsService = settingsService;
        this.indexedSearch = indexedSearch;
    }

    /** Metadata indexed for the catalogue / inventory search box. */
    public static final List<String> VARIANT_SEARCH_FIELDS = List.of(
            "reference", "product.name", "product.description",
            "product.category.code", "product.category.name", "product.model.name",
            "color.name", "size.label");

    /* ------------------------ Stock-in (Step 14) ------------------------- */

    /**
     * Adds stock and records the movement. Idempotency note (Hard Rule 8):
     * a stock-in is a distinct physical delivery — replaying the request is
     * a second delivery and legitimately creates a second movement. Errors
     * are corrected by {@code MANUAL_DECREASE} adjustments; both events stay
     * in the ledger. (Checkout is the only financial operation and carries a
     * mandatory idempotency key instead.)
     */
    @Transactional
    public MovementView stockIn(StockInRequest request, User actor) {
        MovementType type = request.movementType() == null
                ? MovementType.PURCHASE_ENTRY : request.movementType();
        if (!MovementType.isEntryType(type)) {
            throw new BusinessException("INVALID_MOVEMENT_TYPE",
                    "Stock-in accepts INITIAL_ENTRY or PURCHASE_ENTRY only.");
        }
        ProductVariant variant = requireVariant(request.variantId());
        String reason = joinReason(request.source(), request.note());
        int resulting = applyDelta(variant.getId(), request.quantity());
        StockMovement movement = record(variant, type, MovementDirection.IN,
                request.quantity(), resulting, reason, null, actor);
        log.info("Stock-in {} +{} on variant {} by '{}' (balance {})",
                type, request.quantity(), variant.getReference(), actor.getUsername(), resulting);
        return MovementView.from(movement);
    }

    /* --------------------- Adjustments (Step 15) ------------------------- */

    /** Manual increase/decrease; direction derives from the movement type. */
    @Transactional
    public MovementView adjust(AdjustmentRequest request, User actor) {
        if (!MovementType.isAdjustmentType(request.movementType())) {
            throw new BusinessException("INVALID_MOVEMENT_TYPE",
                    "Adjustments accept MANUAL_INCREASE or MANUAL_DECREASE only.");
        }
        ProductVariant variant = requireVariant(request.variantId());
        int delta = request.movementType().isInbound() ? request.quantity() : -request.quantity();
        int resulting = applyDelta(variant.getId(), delta);
        StockMovement movement = record(variant, request.movementType(),
                request.movementType().isInbound() ? MovementDirection.IN : MovementDirection.OUT,
                request.quantity(), resulting, request.reason(), null, actor);
        log.info("Adjustment {} {} on variant {} by '{}' (balance {})",
                request.movementType(), request.quantity(), variant.getReference(),
                actor.getUsername(), resulting);
        return MovementView.from(movement);
    }

    /* ------------------- Movements listings (Step 16) -------------------- */

    @Transactional(readOnly = true)
    public PageResponse<MovementView> movements(Pageable pageable, UUID variantId,
                                                MovementType type, MovementDirection direction,
                                                UUID saleId, Instant dateFrom, Instant dateTo) {
        Pageable effective = PageUtils.sanitize(pageable);
        if (effective.getSort().isUnsorted()) {
            effective = PageRequest.of(effective.getPageNumber(), effective.getPageSize(),
                    Sort.by(Sort.Direction.DESC, "createdAt"));
        }
        Page<StockMovement> page = movementRepository.findAll(
                StockMovementRepository.withFilters(variantId, type, direction, saleId, dateFrom, dateTo),
                effective);
        return PageResponse.from(page, MovementView::from);
    }

    @Transactional(readOnly = true)
    public PageResponse<MovementView> movementsOfVariant(UUID variantId, Pageable pageable) {
        requireVariant(variantId);
        Pageable effective = PageUtils.sanitize(pageable);
        if (effective.getSort().isUnsorted()) {
            effective = PageRequest.of(effective.getPageNumber(), effective.getPageSize(),
                    Sort.by(Sort.Direction.DESC, "createdAt"));
        }
        Page<StockMovement> page = movementRepository.findAll(
                VariantMovementSpec.byVariant(variantId), effective);
        return PageResponse.from(page, MovementView::from);
    }

    /** Final class for the single-variant predicate (kept local for clarity). */
    private static final class VariantMovementSpec {
        private static org.springframework.data.jpa.domain.Specification<StockMovement> byVariant(UUID variantId) {
            return (root, query, cb) -> cb.equal(root.get("variant").get("id"), variantId);
        }
    }

    /* ------------------- Inventory listing (Step 16) --------------------- */

    /**
     * The inventory screen: variants with filters. Default excludes archived
     * products and archived variants (cdc §2-d: fully sold variants are
     * "deleted" traces, they remain queryable via {@code includeArchived}).
     */
    @Transactional(readOnly = true)
    public PageResponse<InventoryItemView> inventory(Pageable pageable, String search,
                                                     UUID categoryId, UUID modelId, UUID colorId,
                                                     UUID sizeId, String stockStatus, Boolean includeArchived) {
        Pageable effective = PageUtils.sanitize(pageable);
        if (effective.getSort().isUnsorted()) {
            effective = PageRequest.of(effective.getPageNumber(), effective.getPageSize(),
                    Sort.by(Sort.Direction.ASC, "product.name", "reference"));
        }
        Boolean archiveFilter = Boolean.TRUE.equals(includeArchived) ? null : Boolean.TRUE;
        Set<UUID> matchingIds = indexedSearch.matchingIds(
                ProductVariant.class, search, VARIANT_SEARCH_FIELDS);
        Specification<ProductVariant> searchSpec = matchingIds != null
                ? VariantSpecs.idIn(matchingIds)
                : VariantSpecs.nameOrReferenceLike(search);
        Page<ProductVariant> page = variantRepository.findAll(
                searchSpec
                        .and(VariantSpecs.categoryId(categoryId))
                        .and(VariantSpecs.modelId(modelId))
                        .and(VariantSpecs.colorId(colorId))
                        .and(VariantSpecs.sizeId(sizeId))
                        .and(VariantSpecs.stockStatus(stockStatus))
                        .and(VariantSpecs.isActive(archiveFilter))
                        .and(VariantSpecs.productActive(archiveFilter)),
                effective);
        return PageResponse.from(page, InventoryService::toItemView);
    }

    /** Variants whose remaining stock is below the threshold — Step 27:
     *  the limit comes from store settings when set (env value is the fallback). */
    @Transactional(readOnly = true)
    public PageResponse<InventoryItemView> lowStock(Pageable pageable, Integer threshold) {
        int limit = threshold != null && threshold >= 0 ? threshold : lowStockThreshold();
        Pageable effective = PageUtils.sanitize(pageable);
        if (effective.getSort().isUnsorted()) {
            effective = PageRequest.of(effective.getPageNumber(), effective.getPageSize(),
                    Sort.by(Sort.Direction.ASC, "stockQuantity", "product.name"));
        }
        Page<ProductVariant> page = variantRepository.findAll(
                Specification.where(VariantSpecs.stockGreaterThan(0))
                        .and(VariantSpecs.stockLessThan(limit))
                        .and(VariantSpecs.isActive(Boolean.TRUE))
                        .and(VariantSpecs.productActive(Boolean.TRUE)),
                effective);
        return PageResponse.from(page, InventoryService::toItemView);
    }

    /* ---------------------------- Internals ------------------------------ */

    /** Settings threshold, guarded: settings read must never break inventory. */
    private int lowStockThreshold() {
        try {
            return settingsService.get().getLowStockThreshold();
        } catch (RuntimeException e) {
            return defaultLowStockThreshold;
        }
    }

    /** Shared row-builder for the inventory and sale-catalog screens. */
    public static InventoryItemView toItemView(ProductVariant v) {
        Product product = v.getProduct();
        return new InventoryItemView(
                v.getId(),
                product.getId(),
                product.getName(),
                v.getReference(),
                product.getCategory().getCode(),
                product.getCategory().getName(),
                product.getModel().getId(),
                product.getModel().getName(),
                v.getColor() != null ? v.getColor().getName() : null,
                v.getSize() != null ? v.getSize().getLabel() : null,
                product.getImagePath(),
                v.getImagePath(),
                v.getPrice(),
                v.getStockQuantity(),
                v.isActive(),
                v.getCreatedAt(),
                v.getUpdatedAt());
    }

    private ProductVariant requireVariant(UUID variantId) {
        return variantRepository.findWithRelationsById(variantId)
                .orElseThrow(() -> new ResourceNotFoundException("ProductVariant", variantId));
    }

    private String joinReason(String source, String note) {
        if (source != null && note != null && !source.isBlank() && !note.isBlank()) {
            return source + " — " + note;
        }
        return source != null && !source.isBlank() ? source : note;
    }

    /**
     * The ONLY writer of stock_quantity. One atomic statement, returns the
     * new balance; zero rows = would go negative → business conflict.
     */
    private int applyDelta(UUID variantId, int delta) {
        List<Integer> updated = jdbc.query(
                """
                UPDATE product_variants
                SET stock_quantity = stock_quantity + ?, updated_at = NOW()
                WHERE id = ? AND stock_quantity + ? >= 0
                RETURNING stock_quantity
                """,
                (rs, i) -> rs.getInt(1), delta, variantId, delta);
        if (updated.isEmpty()) {
            throw new BusinessException("STOCK_INSUFFICIENT",
                    "The requested operation would leave a negative stock.");
        }
        return updated.getFirst();
    }

    private StockMovement record(ProductVariant variant, MovementType type, MovementDirection direction,
                                 int quantity, int resulting, String reason, UUID saleId, User actor) {
        StockMovement movement = new StockMovement();
        movement.setVariant(variant);
        movement.setMovementType(type);
        movement.setDirection(direction);
        movement.setQuantity(quantity);
        movement.setResultingQuantity(resulting);
        movement.setReason(reason);
        movement.setSaleId(saleId);
        movement.setCreatedBy(actor);
        return movementRepository.save(movement);
    }
}
