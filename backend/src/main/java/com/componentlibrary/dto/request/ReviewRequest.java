package com.componentlibrary.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/** Body of claim / approve / reject / publish. `note` is internal; `reason` (reject) is shown to the contributor. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record ReviewRequest(String note, String reason) {
}
