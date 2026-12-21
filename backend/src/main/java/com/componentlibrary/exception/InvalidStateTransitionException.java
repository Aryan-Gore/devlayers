package com.componentlibrary.exception;

/** The submission is not in a state that allows the requested action (answered with 409). */
public class InvalidStateTransitionException extends RuntimeException {
    public InvalidStateTransitionException(String message) {
        super(message);
    }
}
