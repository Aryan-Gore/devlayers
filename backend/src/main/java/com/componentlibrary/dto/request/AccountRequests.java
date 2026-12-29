package com.componentlibrary.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/**
 * Request bodies for profile editing and administration. There is deliberately no field for the role, the
 * account status, the email address or the username in {@link ProfileUpdate}: a user cannot change those
 * about themselves, however the request is crafted.
 */
public final class AccountRequests {

    private AccountRequests() {
    }

    /** Replaces the editable profile fields; a blank value clears the field. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ProfileUpdate(String fullName, String bio, String avatarUrl, String websiteUrl, String githubUrl,
                                String linkedinUrl) {
    }

    /** Administrator: suspend or reactivate. `reason` is kept in the audit log. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record StatusChange(String status, String reason) {
    }

    /** Administrator: USER or MODERATOR only (an administrator can never be created or demoted through the API). */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record RoleChange(String role) {
    }

    /** Administrator: create (`enabled` ignored, always enabled) or edit a category. The slug never changes. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record CategoryWrite(String name, String description, Boolean enabled) {
    }
}
