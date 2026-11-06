package com.store.management.products.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.UUID;

/** Partial update: null fields are left untouched. */
public record VariantUpdateRequest(
        UUID colorId,
        UUID sizeId,
        @Size(max = 80) String reference,
        @DecimalMin(value = "0.00", inclusive = true)
        @Digits(integer = 10, fraction = 2) BigDecimal price,
        Boolean isActive) {
}
