package com.componentlibrary.security;

import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.User;
import com.componentlibrary.repository.UserRepository;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.oauth2.jwt.Jwt;

/**
 * Turns a VERIFIED access token into the signed-in account. The account is read from the database on every
 * request: a deleted or suspended account is refused at once even though its token has not expired, and the
 * role is whatever the database says now, never what any token or client claims.
 * (Not a Spring bean on purpose: SecurityConfig builds it, so it is not picked up as an MVC converter.)
 */
public class JwtUserConverter implements Converter<Jwt, AbstractAuthenticationToken> {

    private final UserRepository users;

    public JwtUserConverter(UserRepository users) {
        this.users = users;
    }

    @Override
    public AbstractAuthenticationToken convert(Jwt jwt) {
        long id;
        try {
            id = Long.parseLong(jwt.getSubject());
        } catch (NumberFormatException | NullPointerException ex) {
            throw new BadCredentialsException("Invalid token subject");
        }
        User user = users.findById(id).orElseThrow(() -> new BadCredentialsException("Unknown account"));
        if (user.getAccountStatus() != AccountStatus.ACTIVE) {
            throw new DisabledException("Account is not active");
        }
        return new AuthUserAuthentication(new AuthUser(user.getId(), user.getUsername(), user.getRole(),
                user.isEmailVerified()));
    }
}
