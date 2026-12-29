package com.componentlibrary.moderation;

import com.componentlibrary.entity.Role;
import com.componentlibrary.security.AuthUser;

/**
 * The moderator or administrator performing a review action, taken from the authenticated principal (never from
 * the request body). `label` is what is written into the history, e.g. "moderator:alice".
 */
public record Actor(Long userId, String label, boolean admin) {

    private static final int CLAIM_COLUMN_LENGTH = 40;

    public static Actor of(AuthUser user) {
        boolean admin = user.role() == Role.ADMIN;
        return new Actor(user.id(), (admin ? "admin:" : "moderator:") + user.username(), admin);
    }

    /** Value for component_submissions.claimed_by (40 characters wide). */
    public String claimLabel() {
        return label.length() > CLAIM_COLUMN_LENGTH ? label.substring(0, CLAIM_COLUMN_LENGTH) : label;
    }
}
