package com.store.management.products.repository;

import com.store.management.products.ProductModel;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ProductModelRepository extends JpaRepository<ProductModel, UUID> {

    /** Category is fetched with the model: DTO mapping happens outside any session. */
    @EntityGraph(attributePaths = {"category"})
    List<ProductModel> findByCategoryIdOrderByNameAsc(UUID categoryId);

    boolean existsByCategoryIdAndNameIgnoreCase(UUID categoryId, String name);
}
