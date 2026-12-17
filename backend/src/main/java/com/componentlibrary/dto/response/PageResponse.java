package com.componentlibrary.dto.response;

import java.util.List;

public record PageResponse<T>(List<T> data, PaginationResponse pagination) {
}
