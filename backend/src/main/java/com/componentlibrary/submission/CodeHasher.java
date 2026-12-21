package com.componentlibrary.submission;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

/** Normalization and fingerprint of a code bundle, used for duplicate detection. */
public final class CodeHasher {

    private CodeHasher() {
    }

    public static String normalize(String code) {
        return code == null ? "" : code.replace("\r\n", "\n").replace('\r', '\n').trim();
    }

    /** SHA-256 over the normalized html, css, javascript and react text. */
    public static String hash(String html, String css, String javascript, String react) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            for (String part : new String[]{html, css, javascript, react}) {
                byte[] bytes = normalize(part).getBytes(StandardCharsets.UTF_8);
                digest.update(Integer.toString(bytes.length).getBytes(StandardCharsets.US_ASCII));
                digest.update((byte) ':');
                digest.update(bytes);
            }
            return HexFormat.of().formatHex(digest.digest());
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is not available", ex);
        }
    }
}
