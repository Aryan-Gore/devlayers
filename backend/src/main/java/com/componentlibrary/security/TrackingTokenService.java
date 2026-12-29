package com.componentlibrary.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.regex.Pattern;

/**
 * LEGACY tracking tokens. Before Phase 6 an anonymous contributor received a token (256 random bits from
 * SecureRandom, shown once) that was the only proof of ownership of a submission. Submissions are now owned by
 * accounts, so no new token is issued; this class only lets the holder of an old token (a) keep reading a
 * pre-accounts submission and (b) link it to an account (POST /submissions/{id}/claim-legacy). Only an
 * HMAC-SHA256 of the token (keyed with TRACKING_TOKEN_SECRET, never in source control) is stored. Without a
 * secret configured, legacy tokens simply stop working: nothing else depends on it.
 */
@Service
public class TrackingTokenService {

    public static final int MIN_SECRET_LENGTH = 32;
    private static final Pattern FORMAT = Pattern.compile("^dlt_[A-Za-z0-9_-]{43}$");

    private final byte[] secret;
    private final SecureRandom random = new SecureRandom();

    public TrackingTokenService(@Value("${app.submissions.token-secret:}") String secret) {
        String value = secret == null ? "" : secret;
        if (!value.isBlank() && value.length() < MIN_SECRET_LENGTH) {
            throw new IllegalStateException("TRACKING_TOKEN_SECRET must be at least " + MIN_SECRET_LENGTH
                    + " characters long (use a random value, e.g. `openssl rand -base64 48`).");
        }
        this.secret = value.isBlank() ? new byte[0] : value.getBytes(StandardCharsets.UTF_8);
    }

    public boolean isEnabled() {
        return secret.length > 0;
    }

    public String generate() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        return "dlt_" + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public static boolean hasValidFormat(String token) {
        return token != null && FORMAT.matcher(token).matches();
    }

    public String hash(String token) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(token.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("HMAC-SHA256 is not available", ex);
        }
    }

    /** Constant-time comparison of the hash of `token` with the stored hash. */
    public boolean matches(String token, String storedHash) {
        if (!hasValidFormat(token) || storedHash == null) {
            return false;
        }
        return MessageDigest.isEqual(hash(token).getBytes(StandardCharsets.UTF_8),
                storedHash.getBytes(StandardCharsets.UTF_8));
    }
}
