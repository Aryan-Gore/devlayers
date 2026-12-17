package com.componentlibrary.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.util.List;

/** The export envelope: { format: "devlayers-components", version: 1, exportedAt, components: [...] }. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record ImportRequest(String format, Integer version, List<ImportItem> components) {
}
