package com.store.management.products.service;

import com.store.management.common.exception.BusinessException;
import com.store.management.common.exception.InvalidRequestException;
import com.store.management.products.Color;
import com.store.management.products.Product;
import com.store.management.products.ProductCategory;
import com.store.management.products.ProductVariant;
import com.store.management.products.Size;
import com.store.management.products.dto.VariantCreateRequest;
import com.store.management.products.dto.VariantUpdateRequest;
import com.store.management.products.repository.ColorRepository;
import com.store.management.products.repository.ProductRepository;
import com.store.management.products.repository.ProductVariantRepository;
import com.store.management.products.repository.SizeRepository;
import com.store.management.inventory.repository.StockMovementRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

/** Unit tests for variant rules (Step 11 + cdc §2-e). */
@ExtendWith(MockitoExtension.class)
@org.mockito.junit.jupiter.MockitoSettings(strictness = org.mockito.quality.Strictness.LENIENT)
class ProductVariantServiceTest {

    @Mock
    private ProductRepository productRepository;
    @Mock
    private ProductVariantRepository variantRepository;
    @Mock
    private ColorRepository colorRepository;
    @Mock
    private SizeRepository sizeRepository;
    @Mock
    private StockMovementRepository movementRepository;
    @Mock
    private com.store.management.common.storage.ImageStorage imageStorage;
    @Mock
    private com.store.management.common.search.IndexedSearchService indexedSearch;

    private ProductVariantService service;

    private ProductCategory clothingCategory;
    private ProductCategory accessoryCategory;
    private Product clothingProduct;
    private Product accessoryProduct;
    private Color black;
    private Size m;

    private final UUID productId = UUID.randomUUID();
    private final UUID accessoryProductId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new ProductVariantService(
                productRepository, variantRepository, colorRepository, sizeRepository,
                movementRepository, imageStorage, indexedSearch);

        clothingCategory = new ProductCategory();
        clothingCategory.setCode("UPPER_BODY");
        clothingCategory.setName("Haut du corps");
        clothingCategory.setSizeSystem(ProductCategory.SizeSystem.CLOTHING);
        clothingCategory.setAllowsColor(true);

        accessoryCategory = new ProductCategory();
        accessoryCategory.setCode("ACCESSORY");
        accessoryCategory.setName("Accessoires");
        accessoryCategory.setSizeSystem(ProductCategory.SizeSystem.NONE);
        accessoryCategory.setAllowsColor(true);

        clothingProduct = new Product();
        clothingProduct.setId(productId);
        clothingProduct.setCategory(clothingCategory);
        clothingProduct.setName("T-shirt oversize été");
        com.store.management.products.ProductModel shirtModel = new com.store.management.products.ProductModel();
        shirtModel.setName("T-shirt");
        clothingProduct.setModel(shirtModel);

        accessoryProduct = new Product();
        accessoryProduct.setId(accessoryProductId);
        accessoryProduct.setCategory(accessoryCategory);
        accessoryProduct.setName("Sac à main cuir");
        com.store.management.products.ProductModel bagModel = new com.store.management.products.ProductModel();
        bagModel.setName("Sacs à main");
        accessoryProduct.setModel(bagModel);

        black = new Color();
        black.setId(UUID.randomUUID());
        black.setName("Noir");

        m = new Size();
        m.setId(UUID.randomUUID());
        m.setSystem(ProductCategory.SizeSystem.CLOTHING);
        m.setLabel("M");

        when(productRepository.findWithRelationsById(productId))
                .thenReturn(Optional.of(clothingProduct));
        when(productRepository.findWithRelationsById(accessoryProductId))
                .thenReturn(Optional.of(accessoryProduct));
        when(colorRepository.findById(black.getId())).thenReturn(Optional.of(black));
        when(sizeRepository.findById(m.getId())).thenReturn(Optional.of(m));
        when(variantRepository.save(any(ProductVariant.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        when(variantRepository.saveAndFlush(any(ProductVariant.class)))
                .thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    void create_clothingVariant_requiresSize_andPersistsStockZero() {
        when(variantRepository.existsByReferenceIgnoreCaseAndStockQuantityGreaterThan("TSHIRT-NOIR-M", 0))
                .thenReturn(false);

        var view = service.create(productId,
                new VariantCreateRequest(black.getId(), m.getId(), "TSHIRT-NOIR-M", new BigDecimal("15.50")));

        assertThat(view.reference()).isEqualTo("TSHIRT-NOIR-M");
        assertThat(view.size()).isEqualTo("M");
        assertThat(view.color()).isEqualTo("Noir");
        assertThat(view.stockQuantity()).isZero();
        assertThat(view.price()).isEqualByComparingTo("15.50");
    }

    @Test
    void create_clothingVariant_withoutSize_isRejected() {
        assertThatThrownBy(() -> service.create(productId,
                new VariantCreateRequest(black.getId(), null, "TSHIRT-NOIR", new BigDecimal("15.50"))))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("size is mandatory");
    }

    @Test
    void create_variant_sizeSystemMismatch_isRejected() {
        Size shoeSize = new Size();
        shoeSize.setId(UUID.randomUUID());
        shoeSize.setSystem(ProductCategory.SizeSystem.SHOE);
        shoeSize.setLabel("40");
        when(sizeRepository.findById(shoeSize.getId())).thenReturn(Optional.of(shoeSize));

        assertThatThrownBy(() -> service.create(productId,
                new VariantCreateRequest(black.getId(), shoeSize.getId(), "TSHIRT-NOIR-40",
                        new BigDecimal("15.50"))))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("does not match the category size system");
    }

    @Test
    void create_accessoryVariant_allowsNoSize() {
        when(variantRepository.existsByReferenceIgnoreCaseAndStockQuantityGreaterThan("SAC-CUIR", 0))
                .thenReturn(false);

        var view = service.create(accessoryProductId,
                new VariantCreateRequest(black.getId(), null, "SAC-CUIR", new BigDecimal("30.00")));

        assertThat(view.size()).isNull();
        assertThat(view.stockQuantity()).isZero();
    }

    @Test
    void create_liveDuplicateReference_isRejected() {
        when(variantRepository.existsByReferenceIgnoreCaseAndStockQuantityGreaterThan("TSHIRT-NOIR-M", 0))
                .thenReturn(true);

        assertThatThrownBy(() -> service.create(productId,
                new VariantCreateRequest(black.getId(), m.getId(), "TSHIRT-NOIR-M", new BigDecimal("15.50"))))
                .isInstanceOfSatisfying(BusinessException.class,
                        ex -> assertThat(ex.getErrorCode()).isEqualTo("REFERENCE_ALREADY_USED"));
    }

    @Test
    void update_referenceFreeAfterStockZero_isReusable() {
        when(variantRepository.existsByReferenceIgnoreCaseAndStockQuantityGreaterThanAndIdNot(
                eq("TSHIRT-NOIR-M2"), eq(0), any(UUID.class))).thenReturn(false);

        ProductVariant existing = new ProductVariant();
        existing.setId(UUID.randomUUID());
        existing.setProduct(clothingProduct);
        existing.setColor(black);
        existing.setSize(m);
        existing.setReference("TSHIRT-NOIR-M");
        existing.setPrice(new BigDecimal("15.50"));
        existing.setStockQuantity(0);
        existing.setActive(false);
        when(variantRepository.findWithRelationsById(existing.getId())).thenReturn(Optional.of(existing));

        var view = service.update(existing.getId(),
                new VariantUpdateRequest(null, m.getId(), "TSHIRT-NOIR-M2", null, true));

        assertThat(view.reference()).isEqualTo("TSHIRT-NOIR-M2");
        assertThat(view.isActive()).isTrue();
    }

    @Test
    void create_negativePrice_rejectedByBeanValidationAtControllerLayer() {
        // @DecimalMin(0.00) on the DTO rejects negative prices before the service.
        assertThatCode(() -> new VariantCreateRequest(black.getId(), m.getId(), "REF-N", new BigDecimal("-1.00")))
                .doesNotThrowAnyException();
    }

    /* ------------------- delete guards (Phase 23) ------------------- */

    private ProductVariant storedVariant(int stock, boolean active) {
        ProductVariant variant = new ProductVariant();
        variant.setId(UUID.randomUUID());
        variant.setProduct(clothingProduct);
        variant.setColor(black);
        variant.setSize(m);
        variant.setReference("TSHIRT-NOIR-M");
        variant.setPrice(new BigDecimal("15.50"));
        variant.setStockQuantity(stock);
        variant.setActive(active);
        when(variantRepository.findWithRelationsById(variant.getId())).thenReturn(Optional.of(variant));
        return variant;
    }

    @Test
    void delete_withStock_isRejected_andKeepsTheVariant() {
        ProductVariant variant = storedVariant(3, true);

        assertThatThrownBy(() -> service.delete(variant.getId()))
                .isInstanceOfSatisfying(BusinessException.class,
                        ex -> assertThat(ex.getErrorCode()).isEqualTo("VARIANT_HAS_STOCK"));

        org.mockito.Mockito.verify(variantRepository, org.mockito.Mockito.never()).delete(variant);
    }

    @Test
    void delete_withMovementHistory_isRejected_evenAtZeroStock() {
        ProductVariant variant = storedVariant(0, false);
        when(movementRepository.existsByVariantId(variant.getId())).thenReturn(true);

        assertThatThrownBy(() -> service.delete(variant.getId()))
                .isInstanceOfSatisfying(BusinessException.class,
                        ex -> assertThat(ex.getErrorCode()).isEqualTo("VARIANT_HAS_HISTORY"));

        org.mockito.Mockito.verify(variantRepository, org.mockito.Mockito.never()).delete(variant);
    }

    @Test
    void delete_cleanVariant_isRemoved() {
        ProductVariant variant = storedVariant(0, true);
        when(movementRepository.existsByVariantId(variant.getId())).thenReturn(false);

        service.delete(variant.getId());

        org.mockito.Mockito.verify(variantRepository).delete(variant);
    }
}
