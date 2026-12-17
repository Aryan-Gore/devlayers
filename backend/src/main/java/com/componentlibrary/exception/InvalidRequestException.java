package com.componentlibrary.exception;

/** The request is well-formed JSON/HTTP but a value is not acceptable (bad page, unknown sort, ...). */
public class InvalidRequestException extends RuntimeException {
    public InvalidRequestException(String message) {
        super(message);
    }
}
