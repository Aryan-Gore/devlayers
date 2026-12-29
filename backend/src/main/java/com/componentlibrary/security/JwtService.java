package com.componentlibrary.security;

import com.componentlibrary.entity.User;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * Short-lived access tokens: signed JWTs (HS256) that carry only who the token was issued to and when it expires.
 * They hold NO role or permission: the server looks the account up on every request, so authority always comes
 * from the database. Access tokens are kept in memory by the browser app; the long-lived credential is the
 * refresh cookie, not this.
 */
@Service
public class JwtService {

    public static final String ISSUER = "devlayers";

    /** A freshly issued access token. */
    public record AccessToken(String value, Instant expiresAt, long expiresInSeconds) {
    }

    private final JwtEncoder encoder;
    private final NimbusJwtDecoder decoder;
    private final Duration lifetime;

    public JwtService(AuthSettings settings) {
        SecretKey key = new SecretKeySpec(settings.jwtSecret(), "HmacSHA256");
        this.encoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));
        NimbusJwtDecoder nimbus = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        nimbus.setJwtValidator(JwtValidators.createDefaultWithIssuer(ISSUER)); // signature, expiry and issuer
        this.decoder = nimbus;
        this.lifetime = settings.accessTokenTtl();
    }

    public AccessToken issue(User user) {
        return issue(user, Instant.now());
    }

    /** Separate entry point so tests can mint a token that is already expired. */
    public AccessToken issue(User user, Instant issuedAt) {
        Instant expiresAt = issuedAt.plus(lifetime);
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(ISSUER)
                .subject(String.valueOf(user.getId()))
                .issuedAt(issuedAt)
                .expiresAt(expiresAt)
                .id(UUID.randomUUID().toString())
                .build();
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        String value = encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
        return new AccessToken(value, expiresAt, lifetime.toSeconds());
    }

    public JwtDecoder decoder() {
        return decoder;
    }
}
