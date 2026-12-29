package com.componentlibrary.exception;

/**
 * The refresh token was replaced only moments ago: two tabs refreshed at the same time and this request lost the
 * race. It is refused (401), but unlike every other refusal the browser's cookie must NOT be cleared, because the
 * cookie jar is shared between tabs and probably already holds the new token the winning tab just received.
 */
public class StaleRefreshTokenException extends UnauthorizedException {
    public StaleRefreshTokenException(String message) {
        super(message);
    }
}
