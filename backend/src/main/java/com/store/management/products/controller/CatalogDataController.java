package com.store.management.products.controller;

import com.store.management.common.exception.BusinessException;
import com.store.management.common.exception.InvalidRequestException;
import com.store.management.common.exception.ResourceNotFoundException;
import com.store.management.products.Color;
import com.store.management.products.ProductCategory;
import com.store.management.products.ProductModel;
import com.store.management.products.Size;
import com.store.management.products.dto.CatalogDtos.CategoryView;
import com.store.management.products.dto.CatalogDtos.ColorView;
import com.store.management.products.dto.CatalogDtos.ModelView;
import com.store.management.products.dto.CatalogDtos.SizeView;
import com.store.management.products.repository.ColorRepository;
import com.store.management.products.repository.ProductCategoryRepository;
import com.store.management.products.repository.ProductModelRepository;
import com.store.management.products.repository.SizeRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * Reference data (Step 9): configurable catalog master data.
 * Reads: any authenticated user. Writes: ADMIN / MANAGER / STOCK_MANAGER.
 * Responses are DTOs — JPA entities are never serialized (LAZY proxies).
 */
@RestController
@RequestMapping("/api/v1/catalog")
@Tag(name = "catalog-data", description = "Reference data: categories, models, colors, sizes")
@SecurityRequirement(name = "sessionCookie")
public class CatalogDataController {

    public record CategoryCreateRequest(@NotBlank String code, @NotBlank String name,
                                        String description, @NotNull ProductCategory.SizeSystem sizeSystem,
                                        Boolean allowsColor, Short sortOrder) {}

    public record ModelCreateRequest(@NotNull UUID categoryId, @NotBlank String name) {}

    public record ColorCreateRequest(@NotBlank String name) {}

    public record SizeCreateRequest(@NotNull ProductCategory.SizeSystem system, @NotBlank String label, Short sortOrder) {}

    public record StatusRequest(boolean isActive) {}

    private final ProductCategoryRepository categoryRepository;
    private final ProductModelRepository modelRepository;
    private final ColorRepository colorRepository;
    private final SizeRepository sizeRepository;

    public CatalogDataController(ProductCategoryRepository categoryRepository,
                                 ProductModelRepository modelRepository,
                                 ColorRepository colorRepository,
                                 SizeRepository sizeRepository) {
        this.categoryRepository = categoryRepository;
        this.modelRepository = modelRepository;
        this.colorRepository = colorRepository;
        this.sizeRepository = sizeRepository;
    }

    /* ------------------------------- Reads ------------------------------- */

    @Operation(summary = "All categories")
    @GetMapping("/categories")
    public List<CategoryView> categories() {
        return categoryRepository.findAll().stream()
                .sorted(java.util.Comparator.comparing(ProductCategory::getCode))
                .map(CategoryView::from)
                .toList();
    }

    @Operation(summary = "Models of the category (active by default)")
    @GetMapping("/models")
    public List<ModelView> models(@RequestParam UUID categoryId,
                                  @RequestParam(required = false) Boolean isActive) {
        return modelRepository.findByCategoryIdOrderByNameAsc(categoryId).stream()
                .filter(model -> isActive == null || model.isActive() == isActive)
                .map(ModelView::from)
                .toList();
    }

    @Operation(summary = "All colors")
    @GetMapping("/colors")
    public List<ColorView> colors(@RequestParam(required = false) Boolean isActive) {
        return colorRepository.findAllByIsActiveTrueOrderByNameAsc().stream()
                .filter(color -> isActive == null || color.isActive() == isActive)
                .map(ColorView::from)
                .toList();
    }

    @Operation(summary = "Sizes of the system used by a category")
    @GetMapping("/sizes")
    public List<SizeView> sizes(@RequestParam ProductCategory.SizeSystem system) {
        return sizeRepository.findAllBySystemAndIsActiveTrueOrderBySortOrderAsc(system).stream()
                .map(SizeView::from)
                .toList();
    }

    /* ------------------------------- Writes ------------------------------ */

    @Operation(summary = "Create a category")
    @PostMapping("/categories")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','STOCK_MANAGER')")
    public CategoryView createCategory(@Valid @RequestBody CategoryCreateRequest request) {
        if (categoryRepository.existsByCodeIgnoreCase(request.code())) {
            throw new BusinessException("CATEGORY_CODE_ALREADY_USED",
                    "Category code '" + request.code() + "' already exists.");
        }
        ProductCategory category = new ProductCategory();
        category.setCode(request.code());
        category.setName(request.name());
        category.setDescription(request.description());
        category.setSizeSystem(request.sizeSystem());
        category.setAllowsColor(request.allowsColor() == null || request.allowsColor());
        category.setSortOrder(request.sortOrder());
        return CategoryView.from(categoryRepository.save(category));
    }

    @Operation(summary = "Archive / reactivate a category")
    @PatchMapping("/categories/{categoryId}/status")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','STOCK_MANAGER')")
    public CategoryView setCategoryStatus(@PathVariable UUID categoryId, @Valid @RequestBody StatusRequest request) {
        ProductCategory category = categoryRepository.findById(categoryId)
                .orElseThrow(() -> new ResourceNotFoundException("ProductCategory", categoryId));
        category.setActive(request.isActive());
        return CategoryView.from(categoryRepository.save(category));
    }

    @Operation(summary = "Create a model for the category")
    @PostMapping("/models")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','STOCK_MANAGER')")
    public ModelView createModel(@Valid @RequestBody ModelCreateRequest request) {
        if (modelRepository.existsByCategoryIdAndNameIgnoreCase(request.categoryId(), request.name())) {
            throw new BusinessException("MODEL_ALREADY_USED",
                    "Model '" + request.name() + "' already exists for this category.");
        }
        ProductCategory category = categoryRepository.findById(request.categoryId())
                .orElseThrow(() -> new ResourceNotFoundException("ProductCategory", request.categoryId()));
        ProductModel model = new ProductModel();
        model.setCategory(category);
        model.setName(request.name());
        return ModelView.from(modelRepository.save(model));
    }

    @Operation(summary = "Archive / reactivate a model")
    @PatchMapping("/models/{modelId}/status")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','STOCK_MANAGER')")
    public ModelView setModelStatus(@PathVariable UUID modelId, @Valid @RequestBody StatusRequest request) {
        ProductModel model = modelRepository.findById(modelId)
                .orElseThrow(() -> new ResourceNotFoundException("ProductModel", modelId));
        model.setActive(request.isActive());
        return ModelView.from(modelRepository.save(model));
    }

    @Operation(summary = "Create a color")
    @PostMapping("/colors")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','STOCK_MANAGER')")
    public ColorView createColor(@Valid @RequestBody ColorCreateRequest request) {
        if (colorRepository.existsByNameIgnoreCase(request.name())) {
            throw new BusinessException("COLOR_ALREADY_USED",
                    "Color '" + request.name() + "' already exists.");
        }
        Color color = new Color();
        color.setName(request.name());
        return ColorView.from(colorRepository.save(color));
    }

    @Operation(summary = "Create a size option for the system")
    @PostMapping("/sizes")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','STOCK_MANAGER')")
    public SizeView createSize(@Valid @RequestBody SizeCreateRequest request) {
        if (request.system() == ProductCategory.SizeSystem.NONE) {
            throw new InvalidRequestException("Sizes belong to CLOTHING or SHOE systems.");
        }
        if (sizeRepository.existsBySystemAndLabelIgnoreCase(request.system(), request.label())) {
            throw new BusinessException("SIZE_ALREADY_USED",
                    "Size '" + request.label() + "' already exists in system " + request.system() + ".");
        }
        Size size = new Size();
        size.setSystem(request.system());
        size.setLabel(request.label());
        size.setSortOrder(request.sortOrder());
        return SizeView.from(sizeRepository.save(size));
    }
}
