package com.componentlibrary.security;

import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.util.List;

/** An authenticated request. The principal is an {@link AuthUser}; there are no credentials to keep around. */
public final class AuthUserAuthentication extends AbstractAuthenticationToken {

    private final transient AuthUser principal;

    public AuthUserAuthentication(AuthUser principal) {
        super(List.of(new SimpleGrantedAuthority("ROLE_" + principal.role().name())));
        this.principal = principal;
        setAuthenticated(true);
    }

    @Override
    public Object getCredentials() {
        return null;
    }

    @Override
    public Object getPrincipal() {
        return principal;
    }

    @Override
    public String getName() {
        return principal.username();
    }
}
