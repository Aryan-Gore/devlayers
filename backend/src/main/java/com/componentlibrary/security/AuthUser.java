package com.componentlibrary.security;

import com.componentlibrary.entity.Role;

/**
 * The signed-in account as the controllers see it. It is rebuilt from the DATABASE on every request (never from
 * the contents of the token), so a role change, a suspension or an unverified email takes effect immediately.
 */
public record AuthUser(Long id, String username, Role role, boolean emailVerified) {

    public boolean isAdmin() {
        return role == Role.ADMIN;
    }

    public boolean canModerate() {
        return role != null && role.canModerate();
    }
}
