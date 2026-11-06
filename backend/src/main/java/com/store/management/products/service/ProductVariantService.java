package com.store.management.products.service;

import com.store.management.common.exception.BusinessException;
import com.store.management.common.exception.InvalidRequestException;
import com.store.management.common.exception.ResourceNotFoundException;
import com.store.management.products.Color;
import com.store.management.products.Product;
import com.store.management.products.ProductCategory;
import com.store.management.products.ProductVariant;
import com.store.management.products.Size;
import com.store.management.products.dto.VariantCreateRequest;
import com.store.management.products.dto.VariantUpdateRequest;
import com.store.management.products.dto.VariantView;
import com.store.management.products.repository.ColorRepository;
import com.store.management.products.repository.ProductRepository;
import com.store.management.products.repository.ProductVariantRepository;
import com.store.management.products.repository.SizeRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * Variant management (Step 11). Reference rule (cdc §2-e, encoded in the DB
 * as a partial unique index on live variants): a reference identifies at
 * most one variant with stock. Initial stock is always 0 — stock enters
 * through stock-in movements (Phase 6), never silently.
 */
@Service
public class ProductVariantService {

    private final ProductRepository productRepository;
    private final ProductVariantRepository variantRepository;
    private final ColorRepository colorRepository;
    private final SizeRepository sizeRepository;

    public ProductVariantService(ProductRepository productRepository,
                                 ProductVariantRepository variantRepository,
                                 ColorRepository colorRepository,
                                 SizeRepository sizeRepository) {
        this.productRepository = productRepository;
        this.variantRepository = variantRepository;
        this.colorRepository = colorRepository;
        this.sizeRepository = sizeRepository;
    }

    @Transactional(readOnly = true)
    public com.store.management.common.pagination.PageResponse<VariantView> search(
            org.springframework.data.domain.Pageable pageable,
            UUID productId, UUID categoryId, UUID colorId, UUID sizeId,
            Boolean isActive, String search) {
        var page = variantRepository.findAll(
                org.springframework.data.jpa.domain.Specification
                        .where(VariantSpecs.productId(productId))
                        .and(VariantSpecs.categoryId(categoryId))
                        .and(VariantSpecs.colorId(colorId))
                        .and(VariantSpecs.sizeId(sizeId))
                        .and(VariantSpecs.isActive(isActive))
                        .and(VariantSpecs.nameOrReferenceLike(search)),
                com.store.management.common.pagination.PageUtils.sanitize(pageable));
        return com.store.management.common.pagination.PageResponse.from(page, VariantView::from);
    }

    @Transactional(readOnly = true)
    public VariantView get(UUID variantId) {
        return VariantView.from(variantRepository.findWithRelationsById(variantId)
                .orElseThrow(() -> new ResourceNotFoundException("Variant", variantId)));
    }

    @Transactional
    public VariantView create(UUID productId, VariantCreateRequest request) {
        Product product = productRepository.findWithRelationsById(productId)
                .orElseThrow(() -> new ResourceNotFoundException("Product", productId));
        ProductCategory category = product.getCategory();

        if (variantRepository
                .existsByReferenceIgnoreCaseAndStockQuantityGreaterThan(request.reference(), 0)) {
            throw new BusinessException("REFERENCE_ALREADY_USED",
                    "Reference '" + request.reference() + "' is already used by a live variant.");
        }

        Color color = null;
        if (request.colorId() != null) {
            if (!category.isAllowsColor()) {
                throw new BusinessException("COLOR_NOT_ALLOWED",
                        "Category '" + category.getName() + "' does not allow colors.");
            }
            color = colorRepository.findById(request.colorId())
                    .orElseThrow(() -> new ResourceNotFoundException("Color", request.colorId()));
        }

        Size size = null;
        if (category.getSizeSystem() == ProductCategory.SizeSystem.NONE) {
            if (request.sizeId() != null) {
                throw new InvalidRequestException(
                        "Category '" + category.getName() + "' does not use sizes.");
            }
        } else {
            if (request.sizeId() == null) {
                throw new InvalidRequestException(
                        "A size is mandatory for category '" + category.getName() + "'.");
            }
            size = sizeRepository.findById(request.sizeId())
                    .orElseThrow(() -> new ResourceNotFoundException("Size", request.sizeId()));
            if (size.getSystem() != category.getSizeSystem()) {
                throw new InvalidRequestException(
                        "Size '" + size.getLabel() + "' does not match the category size system '"
                                + category.getSizeSystem() + "'.");
            }
        }

        ProductVariant variant = new ProductVariant();
        variant.setProduct(product);
        variant.setColor(color);
        variant.setSize(size);
        variant.setReference(request.reference());
        variant.setPrice(request.price());
        variant.setStockQuantity(0);
        variant.setActive(true);
        return VariantView.from(variantRepository.save(variant));
    }

    @Transactional
    public VariantView update(UUID variantId, VariantUpdateRequest request) {
        ProductVariant variant = variantRepository.findWithRelationsById(variantId)
                .orElseThrow(() -> new ResourceNotFoundException("Variant", variantId));

        if (request.reference() != null && !request.reference().isBlank()
                && !request.reference().equalsIgnoreCase(variant.getReference())) {
            // cdc §2-e: only reject when another LIVE variant (stock > 0) holds the reference.
            if (variantRepository.existsByReferenceIgnoreCaseAndStockQuantityGreaterThanAndIdNot(
                    request.reference(), variant.getStockQuantity(), variantId)) {
                throw new BusinessException("REFERENCE_ALREADY_USED",
                        "Reference '" + request.reference() + "' is already used by a live variant.");
            }
            variant.setReference(request.reference());
        }
        if (request.colorId() != null) {
            if (!variant.getProduct().getCategory().isAllowsColor()) {
                throw new BusinessException("COLOR_NOT_ALLOWED",
                        "Category does not allow colors.");
            }
            variant.setColor(colorRepository.findById(request.colorId())
                    .orElseThrow(() -> new ResourceNotFoundException("Color", request.colorId())));
        }
        if (request.sizeId() != null) {
            applySizeChange(variant, request.sizeId());
        }
        if (request.price() != null) {
            variant.setPrice(request.price());
        }
        if (request.isActive() != null) {
            variant.setActive(request.isActive());
        }
        // Flush inside the transaction so @LastModifiedDate is applied to the
        // managed entity BEFORE the DTO is built — otherwise the response
        // carries the pre-commit updatedAt (stale read-after-write).
        return VariantView.from(variantRepository.saveAndFlush(variant));
    }

    private void applySizeChange(ProductVariant variant, UUID sizeId) {
        Size size = sizeRepository.findById(sizeId)
                .orElseThrow(() -> new ResourceNotFoundException("Size", sizeId));
        ProductCategory category = variant.getProduct().getCategory();
        if (category.getSizeSystem() == ProductCategory.SizeSystem.NONE
                || size.getSystem() != category.getSizeSystem()) {
            throw new InvalidRequestException(
                    "Size '" + size.getLabel() + "' does not match the category size system '"
                            + category.getSizeSystem() + "'.");
        }
        variant.setSize(size);
    }
}
