package com.store.management.common.pagination;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

/** Shared pagination guard (Step 5): bounds page size so API lists stay bounded. */
public final class PageUtils {

    public static final int MAX_PAGE_SIZE = 200;
    public static final int DEFAULT_PAGE_SIZE = 20;

    private PageUtils() {}

    /** Clamps size to [1, MAX_PAGE_SIZE] and page to [0, …]. */
    public static Pageable sanitize(Pageable pageable) {
        if (pageable == null || pageable.isUnpaged()) {
            return PageRequest.of(0, DEFAULT_PAGE_SIZE);
        }
        int page = Math.max(0, pageable.getPageNumber());
        int size = Math.min(Math.max(1, pageable.getPageSize()), MAX_PAGE_SIZE);
        Sort sort = pageable.getSort();
        return PageRequest.of(page, size, sort);
    }
}
