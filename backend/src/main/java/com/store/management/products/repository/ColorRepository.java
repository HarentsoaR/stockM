package com.store.management.products.repository;

import com.store.management.products.Color;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ColorRepository extends JpaRepository<Color, UUID> {

    boolean existsByNameIgnoreCase(String name);

    List<Color> findAllByIsActiveTrueOrderByNameAsc();
}
