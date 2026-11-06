package com.store.management.products.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.UUID;

public record VariantCreateRequest(
        UUID colorId,
        UUID sizeId,
        @NotBlank @Size(min = 1, max = 80) String reference,
        @NotNull @DecimalMin(value = "0.00", inclusive = true)
        @Digits(integer = 10, fraction = 2) BigDecimal price) {
}
