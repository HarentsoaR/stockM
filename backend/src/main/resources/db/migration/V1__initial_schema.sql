-- =====================================================================
-- V1__initial_schema.sql — Clothes Management Application
-- Initial schema: users/roles + product catalog (Phase 4).
--
-- Conventions:
--   * IDs: native UUID, DEFAULT uuidv7() (PostgreSQL 18) for index locality.
--   * Money: NUMERIC(12,2) only — never floating point (spec §7).
--   * Timestamps: TIMESTAMPTZ stored as UTC instants; displayed in the
--     store timezone configured via STORE_TIMEZONE.
--   * Soft deletion via `is_active`; rows referenced by historical sales
--     must never be physically deleted (spec §5).
--   * Reference rule (cdc §2-e): a reference is unique only among variants
--     with stock > 0 — enforced by PARTIAL UNIQUE INDEX.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Users, roles (Phase 3)
-- ---------------------------------------------------------------------
CREATE TABLE roles (
    id   UUID PRIMARY KEY DEFAULT uuidv7(),
    code VARCHAR(30)  NOT NULL,
    name VARCHAR(80)  NOT NULL
);
CREATE UNIQUE INDEX uq_roles_code ON roles (code);

CREATE TABLE users (
    id            UUID PRIMARY KEY DEFAULT uuidv7(),
    username      VARCHAR(100)   NOT NULL,
    display_name  VARCHAR(120),
    email         VARCHAR(255),
    password_hash VARCHAR(120)   NOT NULL,
    role_code     VARCHAR(30)    NOT NULL REFERENCES roles (code),
    enabled       BOOLEAN        NOT NULL DEFAULT TRUE,
    version       BIGINT         NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX uq_users_username ON users (LOWER(username));
CREATE UNIQUE INDEX uq_users_email    ON users (LOWER(email)) WHERE email IS NOT NULL;
CREATE INDEX ix_users_role_enabled    ON users (role_code, enabled);

-- ---------------------------------------------------------------------
-- Product reference data (Phase 4, Step 9)
-- ---------------------------------------------------------------------
-- Categories are configurable master data; application logic must not
-- hardcode clothing names (spec §7). size_system selects which size table
-- rows apply to a category's variants.
CREATE TABLE product_categories (
    id            UUID PRIMARY KEY DEFAULT uuidv7(),
    code          VARCHAR(60)    NOT NULL,
    name          VARCHAR(100)   NOT NULL,
    description   VARCHAR(255),
    size_system   VARCHAR(20)    NOT NULL CHECK (size_system IN ('NONE', 'CLOTHING', 'SHOE')),
    allows_color  BOOLEAN        NOT NULL DEFAULT TRUE,
    is_active     BOOLEAN        NOT NULL DEFAULT TRUE,
    sort_order    SMALLINT,
    version       BIGINT         NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX uq_categories_code ON product_categories (code);

-- A "model"/type is a clothing shape under a category (T-shirt, polo, ...).
CREATE TABLE product_models (
    id          UUID PRIMARY KEY DEFAULT uuidv7(),
    category_id UUID          NOT NULL REFERENCES product_categories (id),
    name        VARCHAR(120)  NOT NULL,
    is_active   BOOLEAN       NOT NULL DEFAULT TRUE,
    version     BIGINT        NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX       uq_models_category_name ON product_models (category_id, LOWER(name));
CREATE INDEX              ix_models_category      ON product_models (category_id, is_active);

CREATE TABLE colors (
    id         UUID PRIMARY KEY DEFAULT uuidv7(),
    name       VARCHAR(80)    NOT NULL,
    is_active  BOOLEAN        NOT NULL DEFAULT TRUE,
    version    BIGINT         NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX uq_colors_name ON colors (LOWER(name));

CREATE TABLE sizes (
    id         UUID PRIMARY KEY DEFAULT uuidv7(),
    system_code VARCHAR(20)  NOT NULL CHECK (system_code IN ('CLOTHING', 'SHOE')),
    label      VARCHAR(40)    NOT NULL,
    sort_order SMALLINT,
    is_active  BOOLEAN        NOT NULL DEFAULT TRUE,
    version    BIGINT         NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX uq_sizes_system_label ON sizes (system_code, LOWER(label));
CREATE INDEX        ix_sizes_system       ON sizes (system_code, sort_order);

-- ---------------------------------------------------------------------
-- Products and variants (Phase 4, Step 9)
-- -- Product = the model/design; Variant = a sellable combination
-- -- (color + size) with its own reference, price and stock.
-- ---------------------------------------------------------------------
CREATE TABLE products (
    id          UUID PRIMARY KEY DEFAULT uuidv7(),
    category_id UUID          NOT NULL REFERENCES product_categories (id),
    model_id    UUID          NOT NULL REFERENCES product_models (id),
    name        VARCHAR(160)  NOT NULL,
    description VARCHAR(500),
    is_active   BOOLEAN       NOT NULL DEFAULT TRUE,
    version     BIGINT        NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX uq_products_name      ON products (LOWER(name));
CREATE INDEX        ix_products_filter    ON products (category_id, model_id, is_active);
CREATE INDEX        ix_products_name_srch ON products (LOWER(name) varchar_pattern_ops);

CREATE TABLE product_variants (
    id             UUID PRIMARY KEY DEFAULT uuidv7(),
    product_id     UUID          NOT NULL REFERENCES products (id),
    color_id       UUID          REFERENCES colors (id),
    size_id        UUID          REFERENCES sizes (id),
    reference      VARCHAR(80)   NOT NULL,
    price          NUMERIC(12,2) NOT NULL CHECK (price >= 0),
    stock_quantity INTEGER       NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    is_active      BOOLEAN       NOT NULL DEFAULT TRUE,
    version        BIGINT        NOT NULL DEFAULT 0,
    created_at     TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- cdc §2-e: a reference identifies at most one LIVE variant.
-- A variant is live while it has stock, even if archived, so a reference
-- cannot be silently reused while old stock still exists somewhere.
CREATE UNIQUE INDEX uq_variants_reference_live
    ON product_variants (LOWER(reference)) WHERE stock_quantity > 0;

CREATE INDEX ix_variants_product       ON product_variants (product_id, stock_quantity DESC);
CREATE INDEX ix_variants_reference_srch ON product_variants (LOWER(reference) varchar_pattern_ops);
CREATE INDEX ix_variants_color          ON product_variants (color_id);
CREATE INDEX ix_variants_size           ON product_variants (size_id);
CREATE INDEX ix_variants_active_stock   ON product_variants (is_active, stock_quantity);

-- ---------------------------------------------------------------------
-- Concurrency safety (audit trail for stock comes in the inventory phase):
-- optimistic locking columns are already in place (version).
-- Database check above invariants even if application code fails.
-- ---------------------------------------------------------------------
