package com.componentlibrary.exception;

/** Used for the admin endpoint when it is disabled: behaves exactly like an unknown URL. */
public class NotFoundHiddenException extends RuntimeException {
    public NotFoundHiddenException() {
        super("Not found");
    }
}
