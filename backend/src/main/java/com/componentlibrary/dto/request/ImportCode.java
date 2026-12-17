package com.componentlibrary.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.Size;

@JsonIgnoreProperties(ignoreUnknown = true)
public record ImportCode(
        @Size(max = 60000, message = "code.html is longer than 60000 characters") String html,
        @Size(max = 60000, message = "code.css is longer than 60000 characters") String css,
        @Size(max = 60000, message = "code.javascript is longer than 60000 characters") String javascript,
        @Size(max = 60000, message = "code.react is longer than 60000 characters") String react) {
}
