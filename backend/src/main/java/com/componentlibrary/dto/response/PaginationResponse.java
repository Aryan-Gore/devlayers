package com.componentlibrary.dto.response;

/** `page` is 0-based (Spring), `currentPage` is 1-based (what the UI shows). */
public record PaginationResponse(int page, int currentPage, int pageSize, long totalItems, int totalPages,
                                 boolean hasNextPage, boolean hasPreviousPage) {
}
