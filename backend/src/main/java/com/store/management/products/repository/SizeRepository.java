package com.store.management.products.repository;

import com.store.management.products.ProductCategory;
import com.store.management.products.Size;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface SizeRepository extends JpaRepository<Size, UUID> {

    boolean existsBySystemAndLabelIgnoreCase(ProductCategory.SizeSystem system, String label);

    List<Size> findAllBySystemAndIsActiveTrueOrderBySortOrderAsc(ProductCategory.SizeSystem system);
}
