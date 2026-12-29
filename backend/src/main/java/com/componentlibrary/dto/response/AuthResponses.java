package com.componentlibrary.dto.response;

import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.Role;

import java.time.Instant;

/**
 * Responses of the authentication endpoints. The refresh token is NEVER part of a body (it travels only in the
 * HttpOnly cookie) and neither is anything that could be used to sign in again.
 */
public final class AuthResponses {

    private AuthResponses() {
    }

    public record ProfileView(String bio, String avatarUrl, String websiteUrl, String githubUrl, String linkedinUrl) {
    }

    /** The signed-in user's own account. The email address is shown only to its owner (and to administrators). */
    public record UserView(Long id, String username, String fullName, String email, Role role, AccountStatus status,
                           boolean emailVerified, Instant createdAt, Instant lastLoginAt, ProfileView profile) {
    }

    /** `accessToken` is short-lived and meant to be kept in memory only. */
    public record SessionView(String accessToken, String tokenType, long expiresIn, UserView user) {
    }

    public record MessageView(String message) {
    }
}
