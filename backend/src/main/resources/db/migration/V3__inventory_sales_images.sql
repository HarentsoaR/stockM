-- =====================================================================
-- V3__inventory_sales_images.sql — Clothes Management Application
-- Phases 5-7: product images (Step 12), stock movements (Steps 13-16),
-- sales/checkout with snapshots and idempotency (Steps 17-21).
--
-- Conventions unchanged from V1:
--   * IDs: native UUID, DEFAULT uuidv7() (PostgreSQL 18).
--   * Money: NUMERIC(12,2) only.
--   * Timestamps: TIMESTAMPTZ, UTC instants.
--   * History is immutable: sales/sale_items/stock_movements rows are
--     never physically deleted; corrections are new rows.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Phase 5 (Step 12): product image
-- The DB stores the RELATIVE path under the external storage root;
-- the file itself lives on disk (STORAGE_ROOT/images/stock/…).
-- ---------------------------------------------------------------------
ALTER TABLE products ADD COLUMN image_path VARCHAR(255);

-- ---------------------------------------------------------------------
-- Phase 7 (Step 17): sales
-- ---------------------------------------------------------------------
-- Sale numbers must be unique under concurrency: a database SEQUENCE is
-- the only safe generator (no read-modify-write race, no gap concern).
CREATE SEQUENCE sale_number_seq START 1;

CREATE TABLE sales (
    id              UUID PRIMARY KEY DEFAULT uuidv7(),
    -- e.g. S-2026-000123 (year prefix, 6-digit sequence per sale)
    sale_number     VARCHAR(20)      NOT NULL,
    cashier_id      UUID             NOT NULL REFERENCES users (id),
    subtotal        NUMERIC(12,2)    NOT NULL CHECK (subtotal >= 0),
    total_discount  NUMERIC(12,2)    NOT NULL CHECK (total_discount >= 0),
    total           NUMERIC(12,2)    NOT NULL CHECK (total >= 0),
    payment_method  VARCHAR(20)      NOT NULL DEFAULT 'CASH'
                    CHECK (payment_method IN ('CASH', 'CARD')),
    payment_status  VARCHAR(20)      NOT NULL DEFAULT 'PAID',
    status          VARCHAR(20)      NOT NULL DEFAULT 'COMPLETED'
                    CHECK (status IN ('COMPLETED', 'CANCELLED')),
    -- Checkout retry protection (Step 20): client-supplied key, unique.
    idempotency_key VARCHAR(64)      NOT NULL,
    cancelled_by    UUID             REFERENCES users (id),
    cancelled_at    TIMESTAMPTZ,
    cancel_reason   VARCHAR(500),
    version         BIGINT           NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ      NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ      NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX uq_sales_number      ON sales (sale_number);
CREATE UNIQUE INDEX uq_sales_idempotency ON sales (idempotency_key);
CREATE INDEX        ix_sales_cashier     ON sales (cashier_id, created_at DESC);
CREATE INDEX        ix_sales_created     ON sales (created_at DESC);

-- Snapshot table (Step 17): every line preserves the data AS IT WAS at
-- sale time — historical tickets are never rebuilt from current catalog.
CREATE TABLE sale_items (
    id               UUID PRIMARY KEY DEFAULT uuidv7(),
    sale_id          UUID          NOT NULL REFERENCES sales (id),
    variant_id       UUID          NOT NULL REFERENCES product_variants (id),
    product_name     VARCHAR(160)  NOT NULL,
    reference        VARCHAR(80)   NOT NULL,
    category_name    VARCHAR(100)  NOT NULL,
    model_name       VARCHAR(120)  NOT NULL,
    color            VARCHAR(80),
    size             VARCHAR(40),
    quantity         INTEGER       NOT NULL CHECK (quantity >= 1),
    unit_price       NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
    discount         NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
    final_unit_price NUMERIC(12,2) NOT NULL CHECK (final_unit_price >= 0),
    line_total       NUMERIC(12,2) NOT NULL CHECK (line_total >= 0),
    created_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX ix_sale_items_sale    ON sale_items (sale_id);
CREATE INDEX ix_sale_items_variant ON sale_items (variant_id);

-- ---------------------------------------------------------------------
-- Phase 6 (Step 13): stock movements — the audit trail of every stock
-- change. The live balance stays on product_variants.stock_quantity;
-- every mutation of it MUST come with a movement row in the same
-- transaction. `resulting_quantity` records the balance AFTER the
-- movement so the ledger can be replayed and audited.
-- Only movement types that match the real business process (Step 13:
-- "only implement types that match the real process").
-- ---------------------------------------------------------------------
CREATE TABLE stock_movements (
    id                 UUID PRIMARY KEY DEFAULT uuidv7(),
    variant_id         UUID          NOT NULL REFERENCES product_variants (id),
    movement_type      VARCHAR(30)   NOT NULL CHECK (movement_type IN
                       ('INITIAL_ENTRY', 'PURCHASE_ENTRY', 'MANUAL_INCREASE',
                        'MANUAL_DECREASE', 'SALE', 'CUSTOMER_RETURN')),
    direction          VARCHAR(3)    NOT NULL CHECK (direction IN ('IN', 'OUT')),
    quantity           INTEGER       NOT NULL CHECK (quantity >= 1),
    resulting_quantity INTEGER       NOT NULL CHECK (resulting_quantity >= 0),
    -- Required for manual types, null for system-generated ones.
    reason             VARCHAR(500),
    sale_id            UUID           REFERENCES sales (id),
    created_by         UUID          NOT NULL REFERENCES users (id),
    created_at         TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX ix_movements_variant_time ON stock_movements (variant_id, created_at DESC);
CREATE INDEX ix_movements_time         ON stock_movements (created_at DESC);
CREATE INDEX ix_movements_sale         ON stock_movements (sale_id);
