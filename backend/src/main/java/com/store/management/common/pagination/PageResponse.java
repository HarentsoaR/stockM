package com.store.management.common.pagination;

import org.springframework.data.domain.Page;

import java.util.List;
import java.util.function.Function;

/**
 * Standard paginated response (Step 4 conventions):
 * <pre>
 * GET /api/v1/…?page=0&amp;size=20&amp;sort=name,asc
 * {
 *   "items": [...],
 *   "page": 0, "size": 20, "totalElements": 143, "totalPages": 8
 * }
 * </pre>
 * Sorting uses Spring's `field,direction` syntax; unknown sort fields are
 * rejected by Spring Data. Every list endpoint returns this envelope.
 */
public record PageResponse<T>(List<T> items, int page, int size, long totalElements, int totalPages) {

    public static <E, D> PageResponse<D> from(Page<E> page, Function<E, D> mapper) {
        return new PageResponse<>(
                page.getContent().stream().map(mapper).toList(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages()
        );
    }
}
