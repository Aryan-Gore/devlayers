package com.componentlibrary;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;

/** Builds access tokens the way an attacker (or a buggy client) could, to prove the server refuses them. */
final class TestJwts {

    /** The jwt-secret of application-test.yml. */
    static final String TEST_SECRET = "test-jwt-secret-0123456789-abcdefghijklmnopqrstuvwxyz";

    private static final ObjectMapper JSON = new ObjectMapper();

    private TestJwts() {
    }

    /** A correctly signed token for `userId`, plus any extra claims (for example a forged "role"). */
    static String signed(String secret, long userId, Map<String, Object> extraClaims) {
        SecretKey key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        NimbusJwtEncoder encoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));
        Instant now = Instant.now();
        JwtClaimsSet.Builder claims = JwtClaimsSet.builder()
                .issuer("devlayers")
                .subject(String.valueOf(userId))
                .issuedAt(now)
                .expiresAt(now.plus(Duration.ofMinutes(10)))
                .id(UUID.randomUUID().toString());
        extraClaims.forEach(claims::claim);
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        return encoder.encode(JwtEncoderParameters.from(header, claims.build())).getTokenValue();
    }

    /** A token with the algorithm "none": header and payload only, no signature. */
    static String unsigned(long userId) throws Exception {
        String header = base64("{\"alg\":\"none\",\"typ\":\"JWT\"}");
        String payload = base64("{\"iss\":\"devlayers\",\"sub\":\"" + userId + "\",\"exp\":"
                + Instant.now().plus(Duration.ofMinutes(10)).getEpochSecond() + "}");
        return header + "." + payload + ".";
    }

    /** Keeps header and signature of a real token but swaps in a different subject: the signature no longer fits. */
    static String withSwappedSubject(String realToken, long otherUserId) throws Exception {
        String[] parts = realToken.split("\\.");
        JsonNode payload = JSON.readTree(Base64.getUrlDecoder().decode(parts[1]));
        ((com.fasterxml.jackson.databind.node.ObjectNode) payload).put("sub", String.valueOf(otherUserId));
        return parts[0] + "." + base64(JSON.writeValueAsString(payload)) + "." + parts[2];
    }

    /** The decoded claims of a token, for assertions about what it carries. */
    static JsonNode claimsOf(String token) throws Exception {
        String[] parts = token.split("\\.");
        return JSON.readTree(Base64.getUrlDecoder().decode(parts[1]));
    }

    private static String base64(String text) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(text.getBytes(StandardCharsets.UTF_8));
    }
}
