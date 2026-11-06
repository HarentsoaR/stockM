package com.store.management.products.repository;

import com.store.management.products.ProductCategory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface ProductCategoryRepository extends JpaRepository<ProductCategory, UUID> {

    Optional<ProductCategory> findByCodeIgnoreCase(String code);

    boolean existsByCodeIgnoreCase(String code);
}
