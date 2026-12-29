package com.componentlibrary.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/**
 * Request bodies of the authentication endpoints. Unknown fields are ignored, so a caller can never set a role,
 * a status or "emailVerified" by adding it to the JSON: those fields simply do not exist here.
 * All checking happens in AccountValidator / AuthService, which collect every problem at once.
 */
public final class AuthRequests {

    private AuthRequests() {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Register(String fullName, String username, String email, String password, String confirmPassword,
                           Boolean acceptTerms) {
    }

    /** `identifier` is an email address or a username. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Login(String identifier, String password) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record VerifyEmail(String token) {
    }

    /** Used by "resend verification" and "forgot password". */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record EmailOnly(String email) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ResetPassword(String token, String password, String confirmPassword) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ChangePassword(String currentPassword, String newPassword, String confirmPassword) {
    }
}
