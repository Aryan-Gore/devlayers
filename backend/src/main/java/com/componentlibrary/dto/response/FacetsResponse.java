package com.componentlibrary.dto.response;

import java.util.List;

public record FacetsResponse(List<FacetItem> categories, List<FacetItem> frameworks, List<FacetItem> tags) {
}
