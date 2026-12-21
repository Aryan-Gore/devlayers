package com.componentlibrary.exception;

import java.util.List;

/** One or more fields of a submission are not acceptable (answered with 400 and the list of problems). */
public class ValidationFailedException extends RuntimeException {
    private final List<String> details;

    public ValidationFailedException(List<String> details) {
        super("Validation failed");
        this.details = List.copyOf(details);
    }

    public List<String> getDetails() {
        return details;
    }
}
