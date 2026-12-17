package com.componentlibrary.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

/** Same keys as the frontend catalog contract. `react` is only present on detail responses. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record CodeResponse(String html, String css, String javascript, String react) {
}
