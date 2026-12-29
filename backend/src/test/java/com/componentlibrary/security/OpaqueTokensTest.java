package com.componentlibrary.security;

import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class OpaqueTokensTest {

    @Test
    void aTokenIs256RandomBitsInUrlSafeBase64() {
        String token = OpaqueTokens.generate();

        assertThat(token).hasSize(43).matches("^[A-Za-z0-9_-]{43}$");
        assertThat(OpaqueTokens.plausible(token)).isTrue();
    }

    @Test
    void tokensDoNotRepeat() {
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < 2_000; i++) {
            assertThat(seen.add(OpaqueTokens.generate())).isTrue();
        }
    }

    @Test
    void theShapeCheckRejectsAnythingElse() {
        assertThat(OpaqueTokens.plausible(null)).isFalse();
        assertThat(OpaqueTokens.plausible("")).isFalse();
        assertThat(OpaqueTokens.plausible("A".repeat(42))).isFalse();
        assertThat(OpaqueTokens.plausible("A".repeat(44))).isFalse();
        assertThat(OpaqueTokens.plausible("A".repeat(42) + "=")).isFalse();
        assertThat(OpaqueTokens.plausible("A".repeat(42) + "/")).isFalse();
        assertThat(OpaqueTokens.plausible("A".repeat(42) + " ")).isFalse();
        assertThat(OpaqueTokens.plausible("A".repeat(42) + "\n")).isFalse();
        assertThat(OpaqueTokens.plausible("a.b.c")).isFalse();
        assertThat(OpaqueTokens.plausible("' OR '1'='1")).isFalse();
    }

    @Test
    void theStoredHashIsAPlainSha256InHex() {
        // the standard SHA-256 test vector
        assertThat(OpaqueTokens.sha256("abc")).isEqualTo("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
        String token = OpaqueTokens.generate();
        assertThat(OpaqueTokens.sha256(token)).hasSize(64).matches("^[0-9a-f]{64}$").isNotEqualTo(token);
        assertThat(OpaqueTokens.sha256(token)).isEqualTo(OpaqueTokens.sha256(token));
    }
}
