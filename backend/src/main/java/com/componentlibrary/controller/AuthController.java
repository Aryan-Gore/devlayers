package com.componentlibrary.controller;

import com.componentlibrary.account.AuthService;
import com.componentlibrary.dto.request.AuthRequests;
import com.componentlibrary.dto.response.AuthResponses;
import com.componentlibrary.exception.StaleRefreshTokenException;
import com.componentlibrary.exception.UnauthorizedException;
import com.componentlibrary.security.AuthCookies;
import com.componentlibrary.security.AuthUser;
import com.componentlibrary.security.ClientIp;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Account and session endpoints. The refresh token only ever travels in the HttpOnly cookie: it is set here from
 * the service result and is never written into a JSON body.
 */
@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Authentication")
public class AuthController {

    private static final CacheControl NO_STORE = CacheControl.noStore();
    private static final String MAIL_NOTICE =
            "If an account exists for that address, we have sent an email with the next steps.";

    private final AuthService auth;
    private final AuthCookies cookies;
    private final ClientIp clientIp;

    public AuthController(AuthService auth, AuthCookies cookies, ClientIp clientIp) {
        this.auth = auth;
        this.cookies = cookies;
        this.clientIp = clientIp;
    }

    @PostMapping(value = "/register", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Create an account (role USER). A verification email is sent.")
    public ResponseEntity<AuthResponses.MessageView> register(@RequestBody AuthRequests.Register body,
                                                              HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(NO_STORE)
                .body(auth.register(body, clientIp.of(request)));
    }

    @PostMapping(value = "/login", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Sign in with email or username. Returns an access token; the refresh token is set as an HttpOnly cookie.")
    public ResponseEntity<AuthResponses.SessionView> login(@RequestBody AuthRequests.Login body, HttpServletRequest request) {
        return session(auth.login(body, clientIp.of(request)));
    }

    @PostMapping("/refresh")
    @Operation(summary = "Rotate the refresh cookie and return a new access token")
    public ResponseEntity<AuthResponses.SessionView> refresh(HttpServletRequest request, HttpServletResponse response) {
        try {
            return session(auth.refresh(cookies.read(request), clientIp.of(request)));
        } catch (UnauthorizedException ex) {
            if (!(ex instanceof StaleRefreshTokenException)) {
                response.addHeader(HttpHeaders.SET_COOKIE, cookies.clear());   // the cookie is dead: make the browser drop it
            }   // (after a lost race between tabs the shared cookie jar may already hold the new token: leave it)
            throw ex;
        }
    }

    @PostMapping("/logout")
    @Operation(summary = "Revoke the refresh token and clear the cookie")
    public ResponseEntity<Void> logout(HttpServletRequest request) {
        auth.logout(cookies.read(request));
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookies.clear()).cacheControl(NO_STORE).build();
    }

    @PostMapping("/logout-all")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Sign out of every device")
    public ResponseEntity<Void> logoutAll(@AuthenticationPrincipal AuthUser user) {
        auth.logoutEverywhere(user);
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookies.clear()).cacheControl(NO_STORE).build();
    }

    @GetMapping("/me")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "The signed-in account")
    public ResponseEntity<AuthResponses.UserView> me(@AuthenticationPrincipal AuthUser user) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(auth.me(user));
    }

    @PostMapping(value = "/verify-email", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Confirm an email address with the token from the email")
    public ResponseEntity<AuthResponses.MessageView> verifyEmail(@RequestBody AuthRequests.VerifyEmail body) {
        auth.verifyEmail(body);
        return ResponseEntity.ok().cacheControl(NO_STORE).body(new AuthResponses.MessageView("Your email address is verified."));
    }

    @PostMapping(value = "/resend-verification", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Send a new verification email (the answer never reveals whether the address has an account)")
    public ResponseEntity<AuthResponses.MessageView> resendVerification(@RequestBody AuthRequests.EmailOnly body,
                                                                        HttpServletRequest request) {
        auth.resendVerification(body, clientIp.of(request));
        return ResponseEntity.ok().cacheControl(NO_STORE).body(new AuthResponses.MessageView(MAIL_NOTICE));
    }

    @PostMapping(value = "/forgot-password", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Email a password reset link (the answer never reveals whether the address has an account)")
    public ResponseEntity<AuthResponses.MessageView> forgotPassword(@RequestBody AuthRequests.EmailOnly body,
                                                                    HttpServletRequest request) {
        auth.forgotPassword(body, clientIp.of(request));
        return ResponseEntity.ok().cacheControl(NO_STORE).body(new AuthResponses.MessageView(MAIL_NOTICE));
    }

    @PostMapping(value = "/reset-password", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Set a new password with the token from the reset email; ends every session")
    public ResponseEntity<AuthResponses.MessageView> resetPassword(@RequestBody AuthRequests.ResetPassword body) {
        auth.resetPassword(body);
        return ResponseEntity.ok().cacheControl(NO_STORE)
                .body(new AuthResponses.MessageView("Your password was changed. Please sign in with the new password."));
    }

    @PostMapping(value = "/change-password", consumes = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Change the password (needs the current one); other devices are signed out")
    public ResponseEntity<AuthResponses.SessionView> changePassword(@AuthenticationPrincipal AuthUser user,
                                                                    @RequestBody AuthRequests.ChangePassword body) {
        return session(auth.changePassword(user, body));
    }

    private ResponseEntity<AuthResponses.SessionView> session(AuthService.Session session) {
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookies.issue(session.refreshToken(), session.refreshTtl()))
                .cacheControl(NO_STORE)
                .body(session.body());
    }
}
