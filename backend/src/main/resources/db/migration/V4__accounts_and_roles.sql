-- Phase 6: user accounts, roles, sessions, email verification, password reset, favorites, audit log,
-- submission ownership and the "changes requested" review step.
-- Portable between MySQL 8 and H2 (MySQL mode): plain ADD COLUMN / ADD CONSTRAINT only.
-- Every timestamp is stored in UTC. Passwords and tokens are NEVER stored in clear text:
-- password_hash is a BCrypt hash, token_hash columns are SHA-256 hex digests of random 256-bit tokens.

CREATE TABLE users (
    id                BIGINT       NOT NULL AUTO_INCREMENT,
    username          VARCHAR(30)  NOT NULL,           -- stored lower-case
    email             VARCHAR(254) NOT NULL,           -- stored lower-case
    password_hash     VARCHAR(100) NOT NULL,           -- BCrypt
    full_name         VARCHAR(80)  NOT NULL,
    role              VARCHAR(20)  NOT NULL,           -- USER | MODERATOR | ADMIN
    account_status    VARCHAR(20)  NOT NULL,           -- ACTIVE | SUSPENDED
    email_verified    BOOLEAN      NOT NULL DEFAULT FALSE,
    terms_accepted_at DATETIME(6),
    created_at        DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at        DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    last_login_at     DATETIME(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_users_username UNIQUE (username),
    CONSTRAINT uk_users_email UNIQUE (email)
);
CREATE INDEX idx_users_role_status ON users (role, account_status);
CREATE INDEX idx_users_created ON users (created_at);

CREATE TABLE user_profiles (
    id           BIGINT       NOT NULL AUTO_INCREMENT,
    user_id      BIGINT       NOT NULL,
    bio          VARCHAR(500),
    avatar_url   VARCHAR(300),
    website_url  VARCHAR(200),
    github_url   VARCHAR(200),
    linkedin_url VARCHAR(200),
    updated_at   DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_user_profiles_user UNIQUE (user_id),
    CONSTRAINT fk_user_profiles_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE refresh_tokens (
    id         BIGINT      NOT NULL AUTO_INCREMENT,
    user_id    BIGINT      NOT NULL,
    token_hash VARCHAR(64) NOT NULL,
    expires_at DATETIME(6) NOT NULL,
    revoked_at DATETIME(6),
    rotated    BOOLEAN     NOT NULL DEFAULT FALSE,   -- TRUE when the token was replaced by a refresh (not by logout, suspension or a password change)
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_refresh_tokens_hash UNIQUE (token_hash),
    CONSTRAINT fk_refresh_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX idx_refresh_tokens_user ON refresh_tokens (user_id, revoked_at);

CREATE TABLE email_verification_tokens (
    id         BIGINT      NOT NULL AUTO_INCREMENT,
    user_id    BIGINT      NOT NULL,
    token_hash VARCHAR(64) NOT NULL,
    expires_at DATETIME(6) NOT NULL,
    used_at    DATETIME(6),
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_email_verification_hash UNIQUE (token_hash),
    CONSTRAINT fk_email_verification_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX idx_email_verification_user ON email_verification_tokens (user_id, used_at);

CREATE TABLE password_reset_tokens (
    id         BIGINT      NOT NULL AUTO_INCREMENT,
    user_id    BIGINT      NOT NULL,
    token_hash VARCHAR(64) NOT NULL,
    expires_at DATETIME(6) NOT NULL,
    used_at    DATETIME(6),
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_password_reset_hash UNIQUE (token_hash),
    CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX idx_password_reset_user ON password_reset_tokens (user_id, used_at);

CREATE TABLE user_favorites (
    id           BIGINT      NOT NULL AUTO_INCREMENT,
    user_id      BIGINT      NOT NULL,
    component_id BIGINT      NOT NULL,
    created_at   DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_user_favorites UNIQUE (user_id, component_id),
    CONSTRAINT fk_user_favorites_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_user_favorites_component FOREIGN KEY (component_id) REFERENCES components (id) ON DELETE CASCADE
);

CREATE TABLE audit_logs (
    id            BIGINT        NOT NULL AUTO_INCREMENT,
    actor_user_id BIGINT,                              -- NULL = anonymous / system
    action        VARCHAR(60)   NOT NULL,
    entity_type   VARCHAR(40),
    entity_id     VARCHAR(64),
    details       VARCHAR(2000),                       -- never contains passwords, tokens or other secrets
    created_at    DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT fk_audit_logs_actor FOREIGN KEY (actor_user_id) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX idx_audit_logs_created ON audit_logs (created_at);
CREATE INDEX idx_audit_logs_action ON audit_logs (action, created_at);
CREATE INDEX idx_audit_logs_actor ON audit_logs (actor_user_id, created_at);
CREATE INDEX idx_audit_logs_entity ON audit_logs (entity_type, entity_id);

-- Submission ownership. Every submission that exists before this migration was created anonymously, so its
-- owner cannot be established: it is kept, marked legacy/unclaimed, and never assigned to an arbitrary account.
-- Its original tracking token still works for reading it, and lets its holder claim it once they are logged in.
ALTER TABLE component_submissions ADD COLUMN owner_id BIGINT;
ALTER TABLE component_submissions ADD COLUMN legacy_unclaimed BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE component_submissions ADD COLUMN claimed_by_user_id BIGINT;       -- moderator who holds the review
ALTER TABLE component_submissions ADD CONSTRAINT fk_submissions_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE component_submissions ADD CONSTRAINT fk_submissions_claimer FOREIGN KEY (claimed_by_user_id) REFERENCES users (id) ON DELETE SET NULL;
UPDATE component_submissions SET legacy_unclaimed = TRUE;
CREATE INDEX idx_submissions_owner ON component_submissions (owner_id, status);

-- Who performed a status change (NULL for contributor/legacy rows; changed_by keeps the readable label).
ALTER TABLE submission_history ADD COLUMN actor_user_id BIGINT;
ALTER TABLE submission_history ADD CONSTRAINT fk_submission_history_actor FOREIGN KEY (actor_user_id) REFERENCES users (id) ON DELETE SET NULL;

-- Administrators can disable a category (hidden from the public list and from new submissions) without deleting it.
ALTER TABLE categories ADD COLUMN enabled BOOLEAN NOT NULL DEFAULT TRUE;
