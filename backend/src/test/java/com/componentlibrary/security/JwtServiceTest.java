package com.componentlibrary.security;

import com.componentlibrary.entity.User;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HashSet;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** The access token: signed, short-lived, and carrying no authority of its own. */
class JwtServiceTest {

    private static final String SECRET = "unit-test-secret-that-is-long-enough-0123456789";

    private JwtService service;
    private User user;

    private static JwtService serviceWith(String secret) {
        MockEnvironment env = new MockEnvironment().withProperty("app.auth.jwt-secret", secret);
        return new JwtService(new AuthSettings(env));
    }

    private static String sign(String secret, JwtClaimsSet claims) {
        JwtEncoder encoder = new NimbusJwtEncoder(new ImmutableSecret<>(
                new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256")));
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
    }

    private static String base64Url(String text) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(text.getBytes(StandardCharsets.UTF_8));
    }

    @BeforeEach
    void setUp() {
        service = serviceWith(SECRET);
        user = new User();
        ReflectionTestUtils.setField(user, "id", 42L);
    }

    @Test
    void anIssuedTokenVerifiesAndNamesOnlyTheAccount() {
        JwtService.AccessToken token = service.issue(user);

        Jwt jwt = service.decoder().decode(token.value());

        assertThat(jwt.getSubject()).isEqualTo("42");
        assertThat(jwt.getClaimAsString("iss")).isEqualTo("devlayers");   // not getIssuer(): that insists on a URL
        assertThat(jwt.getHeaders().get("alg")).isEqualTo("HS256");
        assertThat(jwt.getId()).isNotBlank();
        assertThat(jwt.getExpiresAt()).isEqualTo(token.expiresAt().truncatedTo(ChronoUnit.SECONDS));
        // nothing about role, status, email or name: authority is looked up in the database on every request
        assertThat(jwt.getClaims().keySet()).containsExactlyInAnyOrder("iss", "sub", "iat", "exp", "jti");
    }

    @Test
    void theLifetimeIsTenMinutesByDefault() {
        JwtService.AccessToken token = service.issue(user);

        assertThat(token.expiresInSeconds()).isEqualTo(600);
        assertThat(Duration.between(Instant.now(), token.expiresAt())).isBetween(Duration.ofMinutes(9), Duration.ofMinutes(10).plusSeconds(2));
    }

    @Test
    void everyTokenHasItsOwnId() {
        Set<String> ids = new HashSet<>();
        for (int i = 0; i < 50; i++) {
            assertThat(ids.add(service.decoder().decode(service.issue(user).value()).getId())).isTrue();
        }
    }

    @Test
    void anExpiredTokenIsRejected() {
        String expired = service.issue(user, Instant.now().minus(Duration.ofHours(2))).value();

        assertThatThrownBy(() -> service.decoder().decode(expired)).isInstanceOf(JwtException.class);
    }

    @Test
    void aTokenSignedWithAnotherKeyIsRejected() {
        String foreign = serviceWith("a-completely-different-secret-of-sufficient-length-1").issue(user).value();

        assertThatThrownBy(() -> service.decoder().decode(foreign)).isInstanceOf(JwtException.class);
    }

    @Test
    void aTokenFromAnotherIssuerIsRejectedEvenWithTheRightKey() {
        Instant now = Instant.now();
        String token = sign(SECRET, JwtClaimsSet.builder().issuer("someone-else").subject("42")
                .issuedAt(now).expiresAt(now.plusSeconds(300)).id("x").build());

        assertThatThrownBy(() -> service.decoder().decode(token)).isInstanceOf(JwtException.class);
    }

    @Test
    void aTamperedPayloadIsRejected() {
        String[] parts = service.issue(user).value().split("\\.");
        Instant now = Instant.now();
        String payload = base64Url("{\"iss\":\"devlayers\",\"sub\":\"1\",\"iat\":" + now.getEpochSecond()
                + ",\"exp\":" + (now.getEpochSecond() + 600) + ",\"jti\":\"forged\"}");

        assertThatThrownBy(() -> service.decoder().decode(parts[0] + "." + payload + "." + parts[2]))
                .isInstanceOf(JwtException.class);
    }

    @Test
    void anUnsignedTokenWithAlgNoneIsRejected() {
        Instant now = Instant.now();
        String token = base64Url("{\"alg\":\"none\",\"typ\":\"JWT\"}") + "."
                + base64Url("{\"iss\":\"devlayers\",\"sub\":\"42\",\"exp\":" + (now.getEpochSecond() + 600) + "}") + ".";

        assertThatThrownBy(() -> service.decoder().decode(token)).isInstanceOf(JwtException.class);
    }

    @Test
    void garbageIsRejected() {
        for (String garbage : new String[]{"", "abc", "a.b.c", "....", "Bearer x"}) {
            assertThatThrownBy(() -> service.decoder().decode(garbage)).isInstanceOf(JwtException.class);
        }
    }
}
