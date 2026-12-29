package com.componentlibrary.exception;

/** The request is fine but conflicts with the current state of the data (HTTP 409), e.g. deleting something in use. */
public class ConflictException extends RuntimeException {
    public ConflictException(String message) {
        super(message);
    }
}
