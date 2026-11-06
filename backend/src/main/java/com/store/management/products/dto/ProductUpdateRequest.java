package com.store.management.products.dto;

import jakarta.validation.constraints.Size;

/** Partial update of product attributes (category and model are immutable by design). */
public record ProductUpdateRequest(
        @Size(min = 1, max = 160) String name,
        @Size(max = 500) String description) {
}
