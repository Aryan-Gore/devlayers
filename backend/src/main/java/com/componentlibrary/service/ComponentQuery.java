package com.componentlibrary.service;

import java.util.List;

/** A validated, normalized catalog query. Build it with {@link ComponentQueryFactory}. */
public record ComponentQuery(
        int page,
        int size,
        String search,
        String category,
        List<String> frameworks,
        List<String> tags,
        String sortField,
        boolean ascending,
        Boolean featured,
        List<String> ids,
        boolean includeCode) {
}
