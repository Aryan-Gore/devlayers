package com.componentlibrary.dto.response;

public record CategoryResponse(String name, String slug, String description, long count, long popularity) {
}
