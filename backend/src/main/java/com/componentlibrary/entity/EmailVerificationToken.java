package com.componentlibrary.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "email_verification_tokens")
public class EmailVerificationToken extends AbstractToken {

    @Column(name = "used_at")
    private Instant usedAt;

    protected EmailVerificationToken() {
    }

    public EmailVerificationToken(User user, String tokenHash, Instant expiresAt) {
        super(user, tokenHash, expiresAt);
    }

    public Instant getUsedAt() { return usedAt; }
    public boolean isUsed() { return usedAt != null; }
    public void markUsed(Instant when) {
        if (usedAt == null) {
            usedAt = when;
        }
    }
}
