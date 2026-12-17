package com.componentlibrary.config;

import com.componentlibrary.exception.NotFoundHiddenException;
import com.componentlibrary.exception.PayloadTooLargeException;
import com.componentlibrary.exception.UnauthorizedException;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class AdminAccessInterceptorTest {

    private HttpServletRequest request(String method, String token, long length) {
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getMethod()).thenReturn(method);
        when(request.getHeader("X-Admin-Token")).thenReturn(token);
        when(request.getContentLengthLong()).thenReturn(length);
        return request;
    }

    @Test
    void hidesTheAdminAreaWhenNoTokenIsConfigured() {
        var interceptor = new AdminAccessInterceptor("", 1000);
        assertThrows(NotFoundHiddenException.class, () -> interceptor.preHandle(request("POST", "x", 10), null, null));
    }

    @Test
    void rejectsMissingAndWrongTokens() {
        var interceptor = new AdminAccessInterceptor("secret", 1000);
        assertThrows(UnauthorizedException.class, () -> interceptor.preHandle(request("POST", null, 10), null, null));
        assertThrows(UnauthorizedException.class, () -> interceptor.preHandle(request("POST", "secre", 10), null, null));
    }

    @Test
    void acceptsTheRightTokenWithinTheSizeLimit() {
        var interceptor = new AdminAccessInterceptor("secret", 1000);
        assertTrue(interceptor.preHandle(request("POST", "secret", 999), null, null));
        assertThrows(PayloadTooLargeException.class, () -> interceptor.preHandle(request("POST", "secret", 1001), null, null));
    }

    @Test
    void rejectsRequestsWithoutAKnownContentLength() {
        var interceptor = new AdminAccessInterceptor("secret", 1000);
        assertThrows(PayloadTooLargeException.class, () -> interceptor.preHandle(request("POST", "secret", -1), null, null));
    }

    @Test
    void letsCorsPreflightThrough() {
        var interceptor = new AdminAccessInterceptor("secret", 1000);
        assertTrue(interceptor.preHandle(request("OPTIONS", null, 0), null, null));
    }
}
