package com.componentlibrary.exception;

/** The resource existed but is no longer available, e.g. an expired tracking token (answered with 410). */
public class GoneException extends RuntimeException {
    public GoneException(String message) {
        super(message);
    }
}
