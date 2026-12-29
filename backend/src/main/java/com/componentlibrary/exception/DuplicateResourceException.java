package com.componentlibrary.exception;

import java.util.List;

/** The thing already exists (HTTP 409). `details` can name the conflicting fields, e.g. "email: already registered". */
public class DuplicateResourceException extends RuntimeException {
    private final List<String> details;

    public DuplicateResourceException(String message) {
        this(message, List.of());
    }

    public DuplicateResourceException(String message, List<String> details) {
        super(message);
        this.details = List.copyOf(details);
    }

    public List<String> getDetails() {
        return details;
    }
}
