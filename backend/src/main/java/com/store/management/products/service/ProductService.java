package com.store.management.products.service;

import com.store.management.common.pagination.PageResponse;
import com.store.management.common.search.IndexedSearchService;
import com.store.management.common.exception.BusinessException;
import com.store.management.common.exception.ResourceNotFoundException;
import com.store.management.common.pagination.PageUtils;
import com.store.management.products.Product;
import com.store.management.products.ProductCategory;
import com.store.management.products.ProductModel;
import com.store.management.products.dto.ProductCreateRequest;
import com.store.management.products.dto.ProductSummaryView;
import com.store.management.products.dto.ProductUpdateRequest;
import com.store.management.products.dto.ProductView;
import com.store.management.products.dto.VariantView;
import com.store.management.products.repository.ProductCategoryRepository;
import com.store.management.products.repository.ProductModelRepository;
import com.store.management.products.repository.ProductRepository;
import com.store.management.products.repository.ProductVariantRepository;
import com.store.management.products.repository.ProductVariantRepository.ProductStockAggregate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Set;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Product management (Step 10). Hard rules: soft archival only, unique
 * name across the catalog, model must belong to the chosen category.
 */
@Service
public class ProductService {

    private final ProductRepository productRepository;
    private final ProductModelRepository productModelRepository;
    private final ProductVariantRepository productVariantRepository;
    private final ProductCategoryRepository productCategoryRepository;
    private final IndexedSearchService indexedSearch;

    public ProductService(ProductRepository productRepository,
                          ProductModelRepository productModelRepository,
                          ProductVariantRepository productVariantRepository,
                          ProductCategoryRepository productCategoryRepository,
                          IndexedSearchService indexedSearch) {
        this.productRepository = productRepository;
        this.productModelRepository = productModelRepository;
        this.productVariantRepository = productVariantRepository;
        this.productCategoryRepository = productCategoryRepository;
        this.indexedSearch = indexedSearch;
    }

    private static final List<String> SEARCH_FIELDS = List.of(
            "name", "description", "category.code", "category.name", "model.name");

    @Transactional(readOnly = true)
    public PageResponse<ProductSummaryView> search(
            org.springframework.data.domain.Pageable pageable,
            String search, UUID categoryId, UUID modelId, Boolean isActive) {
        Pageable effectivePageable = PageUtils.sanitize(pageable);
        if (effectivePageable.getSort().isUnsorted()) {
            effectivePageable = PageRequest.of(effectivePageable.getPageNumber(),
                    effectivePageable.getPageSize(), Sort.by(Sort.Direction.ASC, "name"));
        }
        Set<UUID> matchingIds = indexedSearch.matchingIds(Product.class, search, SEARCH_FIELDS);
        Specification<Product> searchSpec = matchingIds != null
                ? ProductSpecs.idIn(matchingIds)
                : ProductSpecs.nameLike(search);
        Page<Product> page = productRepository.findAll(
                Specification
                        .where(searchSpec)
                        .and(ProductSpecs.categoryId(categoryId))
                        .and(ProductSpecs.modelId(modelId))
                        .and(ProductSpecs.isActive(isActive)),
                effectivePageable);

        Map<UUID, ProductStockAggregate> aggregates = aggregateFor(page.getContent());

        return PageResponse.from(page, product -> {
            ProductStockAggregate agg = aggregates.get(product.getId());
            return new ProductSummaryView(
                    product.getId(),
                    product.getName(),
                    product.isActive(),
                    product.getCategory().getCode(),
                    product.getCategory().getName(),
                    product.getModel().getName(),
                    agg == null ? 0 : agg.getVariantCount(),
                    agg == null ? 0 : agg.getTotalStock(),
                    agg == null ? null : agg.getMinPrice(),
                    agg == null ? null : agg.getMaxPrice(),
                    product.getCreatedAt(),
                    product.getUpdatedAt());
        });
    }

    @Transactional(readOnly = true)
    public ProductView get(UUID productId) {
        Product product = productRepository.findWithRelationsById(productId)
                .orElseThrow(() -> new ResourceNotFoundException("Product", productId));
        List<VariantView> variants = product.getVariants().stream()
                .sorted(java.util.Comparator.comparing(v -> v.getReference() != null ? v.getReference() : ""))
                .map(VariantView::from)
                .toList();
        return ProductView.from(product, variants);
    }

    @Transactional
    public ProductView create(ProductCreateRequest request) {
        if (productRepository.existsByNameIgnoreCase(request.name())) {
            throw new BusinessException("PRODUCT_NAME_ALREADY_USED",
                    "Product name '" + request.name() + "' already exists.");
        }
        ProductCategory category = requireCategory(request.categoryId());
        ProductModel model = requireModel(request.modelId());
        if (!model.getCategory().getId().equals(category.getId())) {
            throw new BusinessException("MODEL_CATEGORY_MISMATCH",
                    "Model '" + model.getName() + "' does not belong to category '" + category.getName() + "'.");
        }
        Product product = new Product();
        product.setCategory(category);
        product.setModel(model);
        product.setName(request.name());
        product.setDescription(request.description());
        return ProductView.from(productRepository.save(product), List.of());
    }

    @Transactional
    public ProductView update(UUID productId, ProductUpdateRequest request) {
        Product product = requireProduct(productId);
        if (request.name() != null
                && productRepository.existsByNameIgnoreCaseAndIdNot(request.name(), productId)) {
            throw new BusinessException("PRODUCT_NAME_ALREADY_USED",
                    "Product name '" + request.name() + "' already exists.");
        }
        product.setName(request.name() != null ? request.name() : product.getName());
        product.setDescription(request.description() != null ? request.description() : product.getDescription());
        return get(productId);
    }

    /** Archival is the only "deletion" (spec §5) — history keeps the row. */
    @Transactional
    public ProductView setStatus(UUID productId, boolean isActive) {
        Product product = requireProduct(productId);
        product.setActive(isActive);
        return get(productId);
    }

    private Map<UUID, ProductStockAggregate> aggregateFor(List<Product> products) {
        if (products.isEmpty()) {
            return new HashMap<>();
        }
        List<UUID> ids = products.stream().map(Product::getId).toList();
        return productVariantRepository.aggregateByProductIds(ids).stream()
                .collect(Collectors.toMap(ProductStockAggregate::getProductId, Function.identity()));
    }

    private Product requireProduct(UUID id) {
        return productRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Product", id));
    }

    private ProductCategory requireCategory(UUID id) {
        return productCategoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("ProductCategory", id));
    }

    private ProductModel requireModel(UUID id) {
        return productModelRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("ProductModel", id));
    }
}
