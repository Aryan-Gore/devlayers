-- Phase 5: community submissions, moderation history and component versions.
-- Submission rows live in their own tables and never appear in the public catalog until they are published.

-- Current version shown on the public component (the full history lives in component_versions).
ALTER TABLE components ADD COLUMN current_version VARCHAR(20) NOT NULL DEFAULT '1.0.0';

-- One row per published version. Each row keeps its own copy of the code, so an update never
-- overwrites an earlier version.
CREATE TABLE component_versions (
    id                   BIGINT       NOT NULL AUTO_INCREMENT,
    component_id         BIGINT       NOT NULL,
    version_number       VARCHAR(20)  NOT NULL,
    major_number         INT          NOT NULL,
    minor_number         INT          NOT NULL,
    patch_number         INT          NOT NULL,
    version_description  VARCHAR(300) NOT NULL,
    content_hash         VARCHAR(64),
    html_code            LONGTEXT,
    css_code             LONGTEXT,
    javascript_code      LONGTEXT,
    react_code           LONGTEXT,
    source_submission_id BIGINT,
    created_at           DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_component_versions UNIQUE (component_id, version_number),
    CONSTRAINT fk_component_versions_component FOREIGN KEY (component_id) REFERENCES components (id) ON DELETE CASCADE
);
CREATE INDEX idx_component_versions_order ON component_versions (component_id, major_number, minor_number, patch_number);
CREATE INDEX idx_component_versions_hash ON component_versions (content_hash);

-- Components that already exist get version 1.0.0 built from their current code.
INSERT INTO component_versions (component_id, version_number, major_number, minor_number, patch_number,
                                version_description, html_code, css_code, javascript_code, react_code, created_at)
SELECT c.id, '1.0.0', 1, 0, 0, 'Initial release', v.html_code, v.css_code, v.javascript_code, r.source_code, c.created_at
FROM components c
         LEFT JOIN component_code v ON v.component_id = c.id AND v.framework = 'VANILLA'
         LEFT JOIN component_code r ON r.component_id = c.id AND r.framework = 'REACT';

CREATE TABLE component_submissions (
    id                     BIGINT        NOT NULL AUTO_INCREMENT,
    public_id              VARCHAR(36)      NOT NULL,   -- random UUID shown to people; the numeric id is never exposed
    name                   VARCHAR(60)   NOT NULL,
    slug                   VARCHAR(60)   NOT NULL,
    description            VARCHAR(300)  NOT NULL,
    category_id            BIGINT        NOT NULL,
    author_name            VARCHAR(80)   NOT NULL,   -- self-declared display name, NOT a verified identity
    license                VARCHAR(40)   NOT NULL,
    preview_type           VARCHAR(20)   NOT NULL,
    frameworks             VARCHAR(60)   NOT NULL,   -- canonical names joined by commas, e.g. HTML,CSS,React
    status                 VARCHAR(20)   NOT NULL,
    tracking_token_hash    VARCHAR(64)      NOT NULL,   -- HMAC-SHA256 of the tracking token; the token itself is never stored
    tracking_expires_at    DATETIME(6)   NOT NULL,
    updates_slug           VARCHAR(60),              -- set when the submission proposes a new version of a published component
    version_bump           VARCHAR(10),
    version_description    VARCHAR(300),
    content_hash           VARCHAR(64)      NOT NULL,   -- SHA-256 of the normalized code, for duplicate detection
    active_slug            VARCHAR(60),              -- = slug while PENDING/UNDER_REVIEW/APPROVED, else NULL (unique => one open submission per slug)
    claimed_by             VARCHAR(40),              -- unverified moderator label
    published_component_id BIGINT,
    submitted_at           DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at             DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    reviewed_at            DATETIME(6),
    published_at           DATETIME(6),
    rejection_reason       VARCHAR(1000),
    PRIMARY KEY (id),
    CONSTRAINT uk_submissions_public_id UNIQUE (public_id),
    CONSTRAINT uk_submissions_token_hash UNIQUE (tracking_token_hash),
    CONSTRAINT uk_submissions_active_slug UNIQUE (active_slug),
    CONSTRAINT fk_submissions_category FOREIGN KEY (category_id) REFERENCES categories (id),
    CONSTRAINT fk_submissions_component FOREIGN KEY (published_component_id) REFERENCES components (id) ON DELETE SET NULL
);
CREATE INDEX idx_submissions_status_submitted ON component_submissions (status, submitted_at);
CREATE INDEX idx_submissions_category ON component_submissions (category_id, status);
CREATE INDEX idx_submissions_slug ON component_submissions (slug);
CREATE INDEX idx_submissions_content_hash ON component_submissions (content_hash);

-- Same layout as component_code: framework 'VANILLA' = html/css/javascript, 'REACT' = source_code.
CREATE TABLE submission_code (
    id              BIGINT      NOT NULL AUTO_INCREMENT,
    submission_id   BIGINT      NOT NULL,
    framework       VARCHAR(20) NOT NULL,
    html_code       LONGTEXT,
    css_code        LONGTEXT,
    javascript_code LONGTEXT,
    source_code     LONGTEXT,
    PRIMARY KEY (id),
    CONSTRAINT uk_submission_code UNIQUE (submission_id, framework),
    CONSTRAINT fk_submission_code_submission FOREIGN KEY (submission_id) REFERENCES component_submissions (id) ON DELETE CASCADE
);

CREATE TABLE submission_tags (
    id            BIGINT      NOT NULL AUTO_INCREMENT,
    submission_id BIGINT      NOT NULL,
    tag           VARCHAR(40) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_submission_tags UNIQUE (submission_id, tag),
    CONSTRAINT fk_submission_tags_submission FOREIGN KEY (submission_id) REFERENCES component_submissions (id) ON DELETE CASCADE
);

CREATE TABLE submission_history (
    id              BIGINT        NOT NULL AUTO_INCREMENT,
    submission_id   BIGINT        NOT NULL,
    previous_status VARCHAR(20),
    new_status      VARCHAR(20)   NOT NULL,
    feedback        VARCHAR(1000),
    feedback_public BOOLEAN       NOT NULL DEFAULT FALSE,   -- only public feedback is ever shown to the contributor
    changed_by      VARCHAR(60)   NOT NULL,
    changed_at      DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT fk_submission_history_submission FOREIGN KEY (submission_id) REFERENCES component_submissions (id) ON DELETE CASCADE
);
CREATE INDEX idx_submission_history_submission ON submission_history (submission_id, id);
