package com.componentlibrary.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import java.time.Instant;

/** One login session. Rotated on every refresh: the old row is revoked and a new one is issued. */
@Entity
@Table(name = "refresh_tokens")
public class RefreshToken extends AbstractToken {

    @Column(name = "revoked_at")
    private Instant revokedAt;

    /** True when a refresh replaced this token. Tokens ended by logout, suspension or a password change are not "rotated". */
    @Column(name = "rotated", nullable = false)
    private boolean rotated;

    protected RefreshToken() {
    }

    public RefreshToken(User user, String tokenHash, Instant expiresAt) {
        super(user, tokenHash, expiresAt);
    }

    public Instant getRevokedAt() { return revokedAt; }
    public boolean isRevoked() { return revokedAt != null; }
    public boolean isRotated() { return rotated; }

    public void revoke(Instant when) {
        if (revokedAt == null) {
            revokedAt = when;
        }
    }

    /** Ends this token because a refresh replaced it. Only a rotated token coming back is evidence of theft. */
    public void rotate(Instant when) {
        if (revokedAt == null) {
            revokedAt = when;
            rotated = true;
        }
    }
}
