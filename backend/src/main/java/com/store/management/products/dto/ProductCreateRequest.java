package com.store.management.products.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record ProductCreateRequest(
        @NotNull UUID categoryId,
        @NotNull UUID modelId,
        @NotBlank @Size(min = 1, max = 160) String name,
        @Size(max = 500) String description) {
}
