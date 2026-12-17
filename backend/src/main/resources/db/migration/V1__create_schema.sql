-- DevLayers catalog schema. Portable between MySQL 8 and H2 (MySQL mode, used by tests).
-- Create the database itself with utf8mb4, e.g.
--   CREATE DATABASE devlayers CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

CREATE TABLE categories (
    id          BIGINT       NOT NULL AUTO_INCREMENT,
    name        VARCHAR(60)  NOT NULL,
    slug        VARCHAR(80)  NOT NULL,
    description VARCHAR(255),
    created_at  DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_categories_name UNIQUE (name),
    CONSTRAINT uk_categories_slug UNIQUE (slug)
);

CREATE TABLE components (
    id          BIGINT       NOT NULL AUTO_INCREMENT,
    external_id VARCHAR(64)  NOT NULL,   -- public id used by the frontend and favorites, e.g. cmp-001
    name        VARCHAR(60)  NOT NULL,
    slug        VARCHAR(60)  NOT NULL,
    description VARCHAR(300) NOT NULL,
    category_id BIGINT       NOT NULL,
    author_name VARCHAR(80)  NOT NULL,
    license     VARCHAR(40)  NOT NULL,
    preview_type VARCHAR(20) NOT NULL,
    featured    BOOLEAN      NOT NULL DEFAULT FALSE,
    popularity  INT          NOT NULL DEFAULT 0,
    status      VARCHAR(20)  NOT NULL DEFAULT 'PUBLISHED',
    created_at  DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at  DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_components_slug UNIQUE (slug),
    CONSTRAINT uk_components_external_id UNIQUE (external_id),
    CONSTRAINT fk_components_category FOREIGN KEY (category_id) REFERENCES categories (id)
);

CREATE INDEX idx_components_status_category ON components (status, category_id);
CREATE INDEX idx_components_status_popularity ON components (status, popularity);
CREATE INDEX idx_components_status_created ON components (status, created_at);
CREATE INDEX idx_components_status_featured ON components (status, featured, popularity);
CREATE INDEX idx_components_name ON components (name);

-- One row per code bundle: framework 'VANILLA' holds html/css/javascript, 'REACT' holds source_code.
CREATE TABLE component_code (
    id              BIGINT      NOT NULL AUTO_INCREMENT,
    component_id    BIGINT      NOT NULL,
    framework       VARCHAR(20) NOT NULL,
    html_code       LONGTEXT,
    css_code        LONGTEXT,
    javascript_code LONGTEXT,
    source_code     LONGTEXT,
    created_at      DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at      DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_component_code UNIQUE (component_id, framework),
    CONSTRAINT fk_component_code_component FOREIGN KEY (component_id) REFERENCES components (id) ON DELETE CASCADE
);

CREATE TABLE component_tags (
    id           BIGINT      NOT NULL AUTO_INCREMENT,
    component_id BIGINT      NOT NULL,
    tag          VARCHAR(40) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_component_tags UNIQUE (component_id, tag),
    CONSTRAINT fk_component_tags_component FOREIGN KEY (component_id) REFERENCES components (id) ON DELETE CASCADE
);
CREATE INDEX idx_component_tags_tag ON component_tags (tag, component_id);

CREATE TABLE component_frameworks (
    id           BIGINT      NOT NULL AUTO_INCREMENT,
    component_id BIGINT      NOT NULL,
    framework    VARCHAR(20) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_component_frameworks UNIQUE (component_id, framework),
    CONSTRAINT fk_component_frameworks_component FOREIGN KEY (component_id) REFERENCES components (id) ON DELETE CASCADE
);
CREATE INDEX idx_component_frameworks_fw ON component_frameworks (framework, component_id);
