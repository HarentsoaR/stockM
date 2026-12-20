package com.store.management.sales;

import com.store.management.common.exception.BusinessException;
import com.store.management.common.exception.ResourceNotFoundException;
import com.store.management.inventory.InventoryService;
import com.store.management.inventory.MovementDirection;
import com.store.management.inventory.MovementType;
import com.store.management.inventory.StockMovement;
import com.store.management.inventory.dto.InventoryDtos.InventoryItemView;
import com.store.management.common.pagination.PageResponse;
import com.store.management.common.search.IndexedSearchService;
import com.store.management.common.pagination.PageUtils;
import com.store.management.products.ProductVariant;
import com.store.management.products.repository.ProductVariantRepository;
import com.store.management.products.service.VariantSpecs;
import com.store.management.audit.AuditLogService;
import com.store.management.sales.dto.SaleDtos.CancelRequest;
import com.store.management.sales.dto.SaleDtos.CheckoutRequest;
import com.store.management.sales.dto.SaleDtos.PaymentView;
import com.store.management.sales.dto.SaleDtos.SaleItemView;
import com.store.management.sales.dto.SaleDtos.SaleResponse;
import com.store.management.sales.dto.SaleDtos.SaleSummaryView;
import com.store.management.sales.dto.SaleDtos.SaleView;
import com.store.management.sales.repository.SaleRepository;
import com.store.management.sales.repository.SaleSpecs;
import com.store.management.inventory.repository.StockMovementRepository;
import com.store.management.settings.SettingsService;
import com.store.management.users.User;
import com.store.management.users.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.Year;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Sales and checkout (Steps 18-21).
 *
 * <p><b>Checkout atomicity (Step 20):</b> in ONE transaction — validate,
 * then deduct stock by an atomic conditional UPDATE per variant (ordered by
 * id to prevent deadlocks), then insert the sale, its frozen item snapshots
 * and the SALE movements. Any failure rolls everything back: no sale without
 * stock deduction, no deduction without a sale.
 *
 * <p><b>Idempotency (Hard Rule 8):</b> the client supplies `idempotencyKey`,
 * stored with a UNIQUE constraint. A retry returns the original sale
 * (created=false) instead of double-selling.
 */
@Service
public class SaleService {

    private static final Logger log = LoggerFactory.getLogger(SaleService.class);

    private final SaleRepository saleRepository;
    private final ProductVariantRepository variantRepository;
    private final StockMovementRepository movementRepository;
    private final UserRepository userRepository;
    private final InventoryService inventoryService;
    private final SettingsService settingsService;
    private final AuditLogService auditLogService;
    private final JdbcTemplate jdbc;
    private final IndexedSearchService indexedSearch;

    public SaleService(SaleRepository saleRepository,
                       ProductVariantRepository variantRepository,
                       StockMovementRepository movementRepository,
                       UserRepository userRepository,
                       InventoryService inventoryService,
                       SettingsService settingsService,
                       AuditLogService auditLogService,
                       JdbcTemplate jdbc,
                       IndexedSearchService indexedSearch) {
        this.saleRepository = saleRepository;
        this.variantRepository = variantRepository;
        this.movementRepository = movementRepository;
        this.userRepository = userRepository;
        this.inventoryService = inventoryService;
        this.settingsService = settingsService;
        this.auditLogService = auditLogService;
        this.jdbc = jdbc;
        this.indexedSearch = indexedSearch;
    }

    private static final java.util.List<String> SALE_SEARCH_FIELDS = java.util.List.of(
            "saleNumber", "cashier.username", "cashier.displayName",
            "items.productName", "items.reference", "items.categoryName",
            "items.modelName", "items.color", "items.size");

    /* --------------- Sale catalog for the POS screen (Step 18) ------------ */

    /** Active variants with stock > 0 only (cdc §2-d: zero = not rendered). */
    @Transactional(readOnly = true)
    public PageResponse<InventoryItemView> catalog(Pageable pageable, String search,
                                                   UUID categoryId, UUID modelId, UUID colorId, UUID sizeId) {
        Pageable effective = PageUtils.sanitize(pageable);
        if (effective.getSort().isUnsorted()) {
            effective = PageRequest.of(effective.getPageNumber(), effective.getPageSize(),
                    org.springframework.data.domain.Sort.by(
                            org.springframework.data.domain.Sort.Direction.ASC, "product.name", "reference"));
        }
        java.util.Set<UUID> matchingIds = indexedSearch.matchingIds(
                ProductVariant.class, search, InventoryService.VARIANT_SEARCH_FIELDS);
        Specification<ProductVariant> searchSpec = matchingIds != null
                ? VariantSpecs.idIn(matchingIds)
                : VariantSpecs.nameOrReferenceLike(search);
        Page<ProductVariant> page = variantRepository.findAll(
                searchSpec
                        .and(VariantSpecs.categoryId(categoryId))
                        .and(VariantSpecs.modelId(modelId))
                        .and(VariantSpecs.colorId(colorId))
                        .and(VariantSpecs.sizeId(sizeId))
                        .and(VariantSpecs.isActive(Boolean.TRUE))
                        .and(VariantSpecs.productActive(Boolean.TRUE))
                        .and(VariantSpecs.stockGreaterThan(0)),
                effective);
        return PageResponse.from(page, InventoryService::toItemView);
    }

    /* -------------------------- Checkout (Step 20) ------------------------ */

    @Transactional
    public SaleResponse checkout(CheckoutRequest request, User actor) {
        // 1. Idempotency pre-check — replay returns the original sale.
        var existing = saleRepository.findByIdempotencyKey(request.idempotencyKey());
        if (existing.isPresent()) {
            return new SaleResponse(SaleView.from(findWithItems(existing.get().getId())), false);
        }

        // 2. Merge-by-id validation. Duplicate lines are rejected so pricing
        //    stays unambiguous; the cart merges them client-side.
        Map<UUID, Integer> quantities = new LinkedHashMap<>();
        Map<UUID, BigDecimal> overrides = new HashMap<>();
        for (var item : request.items()) {
            if (quantities.containsKey(item.variantId())) {
                throw new BusinessException("DUPLICATE_VARIANT_LINE",
                        "Variant " + item.variantId() + " appears twice in the cart.");
            }
            quantities.put(item.variantId(), item.quantity());
            if (item.unitPrice() != null) {
                overrides.put(item.variantId(), item.unitPrice());
            }
        }

        // 3. Load every variant in one query (no N+1), validate state.
        List<ProductVariant> variants = variantRepository.findAll(
                VariantSpecs.idIn(quantities.keySet()));
        Map<UUID, ProductVariant> byId = new HashMap<>();
        for (ProductVariant v : variants) {
            byId.put(v.getId(), v);
        }
        if (byId.size() != quantities.size()) {
            Set<UUID> missing = new HashSet<>(quantities.keySet());
            missing.removeAll(byId.keySet());
            throw new ResourceNotFoundException("ProductVariant", missing.iterator().next());
        }
        for (Map.Entry<UUID, Integer> line : quantities.entrySet()) {
            ProductVariant v = byId.get(line.getKey());
            if (!v.isActive() || !v.getProduct().isActive()) {
                throw new BusinessException("VARIANT_NOT_SELLABLE",
                        "Variant '" + v.getReference() + "' is no longer sellable.");
            }
        }

        // 4. Server-side pricing (Step 19): catalog price is authoritative;
        //    overrides may only LOWER the price (a reduction, cdc §3).
        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal total = BigDecimal.ZERO;
        record Line(ProductVariant variant, int quantity, BigDecimal unit,
                    BigDecimal discount, BigDecimal lineTotal) {}
        List<Line> lines = new java.util.ArrayList<>();
        for (Map.Entry<UUID, Integer> entry : quantities.entrySet()) {
            ProductVariant v = byId.get(entry.getKey());
            int quantity = entry.getValue();
            BigDecimal unit = v.getPrice().setScale(2, java.math.RoundingMode.HALF_UP);
            BigDecimal finalUnit = overrides.containsKey(v.getId())
                    ? overrides.get(v.getId()).setScale(2, java.math.RoundingMode.HALF_UP)
                    : unit;
            if (finalUnit.compareTo(unit) > 0) {
                throw new BusinessException("PRICE_OVERRIDE_INVALID",
                        "The price of '" + v.getReference() + "' cannot exceed its catalog price.");
            }
            BigDecimal discount = unit.subtract(finalUnit);
            BigDecimal lineTotal = finalUnit
                    .multiply(BigDecimal.valueOf(quantity))
                    .setScale(2, java.math.RoundingMode.HALF_UP);
            subtotal = subtotal.add(unit.multiply(BigDecimal.valueOf(quantity)));
            total = total.add(lineTotal);
            lines.add(new Line(v, quantity, unit, discount, lineTotal));
        }
        subtotal = subtotal.setScale(2, java.math.RoundingMode.HALF_UP);
        total = total.setScale(2, java.math.RoundingMode.HALF_UP);
        BigDecimal totalDiscount = subtotal.subtract(total).setScale(2, java.math.RoundingMode.HALF_UP);

        // 4bis. Checkout payment (Step 22): the settlement is validated here
        //    so it lives in the SAME transaction as the sale — a paid sale
        //    never commits without its payment row, and a payment never
        //    hangs without the sale (atomicity, Hard Rule 6/9).
        PaymentMethod method = request.paymentMethod() == null ? PaymentMethod.CASH : request.paymentMethod();
        BigDecimal amountReceived;
        BigDecimal changeDue;
        if (method == PaymentMethod.CASH) {
            // Cash: what the customer handed over must cover the total.
            // Default = exact total (no change due) for the plain path.
            amountReceived = request.cashReceived() != null
                    ? request.cashReceived() : total;
            if (amountReceived.compareTo(total) < 0) {
                throw new BusinessException("PAYMENT_INSUFFICIENT",
                        "Cash received (" + amountReceived + ") is less than the total ("
                                + total + ").");
            }
            changeDue = amountReceived.subtract(total);
        } else {
            // Card: the terminal settles the exact amount; no cash involved.
            amountReceived = total;
            changeDue = BigDecimal.ZERO;
        }

        // 4ter. Discount ceiling (Step 27): a per-line reduction may never
        //    exceed the configured percentage — retail guard against typos.
        int maxDiscountPercent = settingsService.get().getMaxDiscountPercent();
        for (Line line : lines) {
            if (line.discount().signum() > 0) {
                int percent = line.discount()
                        .multiply(BigDecimal.valueOf(100))
                        .divide(line.unit(), 0, RoundingMode.DOWN)
                        .intValue();
                if (percent > maxDiscountPercent) {
                    throw new BusinessException("DISCOUNT_LIMIT_EXCEEDED",
                            "The reduction of '" + line.variant().getReference()
                                    + "' (" + percent + "%) exceeds the allowed maximum of "
                                    + maxDiscountPercent + "%.");
                }
            }
        }

        // 5. Insert the sale skeleton FIRST — the idempotency collision is
        //    detected BEFORE any stock write, so a racing duplicate commits
        //    nothing and returns the original sale (exactly-once deduction).
        Sale sale = new Sale();
        sale.setSaleNumber(nextSaleNumber());
        sale.setCashier(userRepository.getReferenceById(actor.getId()));
        sale.setSubtotal(subtotal);
        sale.setTotalDiscount(totalDiscount);
        sale.setTotal(total);
        sale.setPaymentMethod(request.paymentMethod() == null ? PaymentMethod.CASH : request.paymentMethod());
        sale.setIdempotencyKey(request.idempotencyKey());
        try {
            sale = saleRepository.saveAndFlush(sale);
        } catch (DataIntegrityViolationException ex) {
            // A concurrent twin with the same key already committed — the
            // original sale is authoritative; nothing was deducted here.
            Sale winner = saleRepository.findByIdempotencyKey(request.idempotencyKey())
                    .orElseThrow(() -> new BusinessException("CONFLICT", "Duplicated checkout request."));
            log.warn("Checkout idempotency collision on key {} — returning the original sale {}",
                    request.idempotencyKey(), winner.getSaleNumber());
            return new SaleResponse(SaleView.from(findWithItems(winner.getId())), false);
        }

        // 6. Deduct stock — one atomic conditional UPDATE per variant,
        //    ordered by id. Zero rows = oversell attempt → 409; the sale
        //    skeleton above rolls back with the transaction.
        List<UUID> orderedIds = quantities.keySet().stream().sorted().toList();
        Map<UUID, Integer> resultingByVariant = new HashMap<>();
        for (UUID variantId : orderedIds) {
            int quantity = quantities.get(variantId);
            List<Integer> updated = jdbc.query(
                    """
                    UPDATE product_variants
                    SET stock_quantity = stock_quantity - ?, updated_at = NOW()
                    WHERE id = ? AND stock_quantity >= ?
                    RETURNING stock_quantity
                    """,
                    (rs, i) -> rs.getInt(1), quantity, variantId, quantity);
            if (updated.isEmpty()) {
                ProductVariant v = byId.get(variantId);
                throw new BusinessException("STOCK_CHANGED_WHILE_CHECKOUT",
                        "Stock no longer sufficient for '" + v.getReference() + "'.");
            }
            resultingByVariant.put(variantId, updated.getFirst());
        }

        // 7. Frozen snapshots + SALE movements + payment — same atomic commit.
        for (Line line : lines) {
            ProductVariant v = line.variant();
            SaleItem item = new SaleItem();
            item.setVariantId(v.getId());
            item.setProductName(v.getProduct().getName());
            item.setReference(v.getReference());
            item.setCategoryName(v.getProduct().getCategory().getName());
            item.setModelName(v.getProduct().getModel().getName());
            item.setColor(v.getColor() != null ? v.getColor().getName() : null);
            item.setSize(v.getSize() != null ? v.getSize().getLabel() : null);
            item.setQuantity(line.quantity());
            item.setUnitPrice(line.unit());
            item.setDiscount(line.discount());
            item.setFinalUnitPrice(line.unit().subtract(line.discount()));
            item.setLineTotal(line.lineTotal());
            sale.addItem(item);
        }
        Payment payment = new Payment();
        payment.setSale(sale);
        payment.setMethod(method);
        payment.setAmount(total);
        payment.setAmountReceived(amountReceived);
        payment.setChangeDue(changeDue);
        payment.setReference(request.paymentReference());
        payment.setPaidAt(Instant.now());
        payment.setCreatedBy(actor.getId());
        sale.addPayment(payment);
        try {
            sale = saleRepository.saveAndFlush(sale);
        } catch (DataIntegrityViolationException ex) {
            // Lost the idempotency race: the concurrent twin already committed.
            Sale winner = saleRepository.findByIdempotencyKey(request.idempotencyKey())
                    .orElseThrow(() -> ex);
            log.warn("Checkout idempotency collision on key {} — returning the original sale {}",
                    request.idempotencyKey(), winner.getSaleNumber());
            return new SaleResponse(SaleView.from(findWithItems(winner.getId())), false);
        }
        for (Line line : lines) {
            StockMovement movement = new StockMovement();
            movement.setVariant(line.variant());
            movement.setMovementType(MovementType.SALE);
            movement.setDirection(MovementDirection.OUT);
            movement.setQuantity(line.quantity());
            movement.setResultingQuantity(resultingByVariant.get(line.variant().getId()));
            movement.setReason("Sale " + sale.getSaleNumber());
            movement.setSaleId(sale.getId());
            movement.setCreatedBy(userRepository.getReferenceById(actor.getId()));
            movementRepository.save(movement);
        }
        log.info("Sale {} confirmed: total={}, lines={} by '{}'",
                sale.getSaleNumber(), total, lines.size(), actor.getUsername());
        return new SaleResponse(SaleView.from(sale), true);
    }

    /* ------------------------- Read / cancel (21) ------------------------- */

    /**
     * Sale detail: any staff role sees all, a CASHIER only their own sales
     * (object-level authorization, deny-by-default).
     */
    @Transactional(readOnly = true)
    public SaleView get(UUID saleId, User actor) {
        return SaleView.from(requireReadableSale(saleId, actor));
    }

    /** Items of one sale, under the same read rule. */
    @Transactional(readOnly = true)
    public List<SaleItemView> items(UUID saleId, User actor) {
        return requireReadableSale(saleId, actor).getItems().stream()
                .map(SaleItemView::from).toList();
    }

    /** Shared authorization (Steps 21/24): returns the sale when the actor may read it. */
    @Transactional(readOnly = true)
    public Sale requireReadableSale(UUID saleId, User actor) {
        Sale sale = findWithItems(saleId);
        requireCanRead(sale, actor);
        return sale;
    }

    /**
     * Sale history (Step 24, Phase 9): filtered, paginated summaries. A
     * CASHIER is FORCED to their own sales server-side — the filters may
     * not widen their scope.
     */
    @Transactional(readOnly = true)
    public PageResponse<SaleSummaryView> history(Pageable pageable, String saleNumberLike,
                                                 Instant dateFrom, Instant dateTo,
                                                 UUID cashierId, PaymentMethod paymentMethod,
                                                 SaleStatus status, BigDecimal minTotal, BigDecimal maxTotal,
                                                 User actor) {
        Pageable effective = PageUtils.sanitize(pageable);
        if (effective.getSort().isUnsorted()) {
            effective = PageRequest.of(effective.getPageNumber(), effective.getPageSize(),
                    org.springframework.data.domain.Sort.by(
                            org.springframework.data.domain.Sort.Direction.DESC, "createdAt"));
        }
        java.util.Set<UUID> matchingSaleIds = indexedSearch.matchingIds(
                Sale.class, saleNumberLike, SALE_SEARCH_FIELDS);
        Specification<Sale> saleSearchSpec = matchingSaleIds != null
                ? SaleSpecs.idIn(matchingSaleIds)
                : SaleSpecs.saleNumberLike(saleNumberLike);
        Specification<Sale> spec = SaleSpecs.all()
                .and(saleSearchSpec)
                .and(SaleSpecs.createdAtFrom(dateFrom))
                .and(SaleSpecs.createdAtTo(dateTo))
                .and(SaleSpecs.cashierId(cashierId))
                .and(SaleSpecs.paymentMethod(paymentMethod))
                .and(SaleSpecs.status(status))
                .and(SaleSpecs.minTotal(minTotal))
                .and(SaleSpecs.maxTotal(maxTotal));
        if ("CASHIER".equals(actor.getRole().name())) {
            // Object-level scope: a cashier can only ever browse their own sales.
            spec = spec.and(SaleSpecs.cashierId(actor.getId()));
        }
        Page<Sale> page = saleRepository.findAll(spec, effective);
        return PageResponse.from(page, SaleSummaryView::from);
    }

    /**
     * Cancellation (Step 21): ADMIN/MANAGER only, one-shot (state machine via
     * conditional UPDATE), requires a reason, restores stock as
     * CUSTOMER_RETURN movements linked to the sale. The original sale and its
     * movements are preserved verbatim.
     */
    @Transactional
    public SaleView cancel(UUID saleId, CancelRequest request, User actor) {
        int cancelled = jdbc.update(
                """
                UPDATE sales
                SET status = 'CANCELLED', cancelled_by = ?, cancelled_at = NOW(),
                    cancel_reason = ?, updated_at = NOW()
                WHERE id = ? AND status = 'COMPLETED'
                """,
                actor.getId(), request.reason(), saleId);
        if (cancelled == 0) {
            if (saleRepository.findById(saleId).isEmpty()) {
                throw new ResourceNotFoundException("Sale", saleId);
            }
            throw new BusinessException("ALREADY_CANCELLED",
                    "This sale has already been cancelled.");
        }
        Sale sale = findWithItems(saleId);
        auditLogService.record(actor, "SALE_CANCELLED", "SALE", sale.getId(),
                "Sale " + sale.getSaleNumber() + " cancelled — " + request.reason());
        for (SaleItem item : sale.getItems()) {
            ProductVariant variant = variantRepository.findById(item.getVariantId())
                    .orElseThrow(() -> new ResourceNotFoundException("ProductVariant", item.getVariantId()));
            int resulting = inventoryServiceApplyIn(item.getVariantId(), item.getQuantity());
            StockMovement movement = new StockMovement();
            movement.setVariant(variant);
            movement.setMovementType(MovementType.CUSTOMER_RETURN);
            movement.setDirection(MovementDirection.IN);
            movement.setQuantity(item.getQuantity());
            movement.setResultingQuantity(resulting);
            movement.setReason("Restock after cancellation of sale " + sale.getSaleNumber()
                    + " — " + request.reason());
            movement.setSaleId(sale.getId());
            movement.setCreatedBy(userRepository.getReferenceById(actor.getId()));
            movementRepository.save(movement);
        }
        log.info("Sale {} cancelled by '{}' — reason: {}",
                sale.getSaleNumber(), actor.getUsername(), request.reason());
        return SaleView.from(sale);
    }

    /* ---------------------------- Internals ------------------------------ */

    private int inventoryServiceApplyIn(UUID variantId, int quantity) {
        List<Integer> updated = jdbc.query(
                """
                UPDATE product_variants
                SET stock_quantity = stock_quantity + ?, updated_at = NOW()
                WHERE id = ?
                RETURNING stock_quantity
                """,
                (rs, i) -> rs.getInt(1), quantity, variantId);
        return updated.getFirst();
    }

    private Sale findWithItems(UUID saleId) {
        return saleRepository.findWithItemsById(saleId)
                .orElseThrow(() -> new ResourceNotFoundException("Sale", saleId));
    }

    private void requireCanRead(Sale sale, User actor) {
        if (Set.of("ADMIN", "MANAGER").contains(actor.getRole().name())) {
            return;
        }
        if (!sale.getCashier().getId().equals(actor.getId())) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "A cashier can only view their own sales.");
        }
    }

    /** Unique under concurrency: the DB sequence is the single generator. */
    private String nextSaleNumber() {
        Long seq = jdbc.queryForObject("select nextval('sale_number_seq')", Long.class);
        return String.format("S-%04d-%06d", Year.now().getValue(), seq);
    }
}
