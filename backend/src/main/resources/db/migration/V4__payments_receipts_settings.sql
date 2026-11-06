-- =====================================================================
-- V4__payments_receipts_settings.sql — Clothes Management Application
-- Phases 8-12: payments + receipt data (Step 22), store settings (Step 27),
-- audit log for sensitive actions (Steps 26/28), dashboard indexes (Step 29).
--
-- Conventions unchanged from V1-V3:
--   * IDs: native UUID, DEFAULT uuidv7() (PostgreSQL 18).
--   * Money: NUMERIC(12,2) only.
--   * Timestamps: TIMESTAMPTZ, UTC instants.
--   * Financial history (payments) is immutable — corrections are new rows.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Phase 8 (Step 22): payments. One payment row per completed sale —
-- the checkout records the full settlement in the SAME transaction as
-- the sale, so the sale can never exist without its payment for a
-- settled total. Payments are IMMUTABLE after insert (trigger below):
-- a refund/correction is a future row, never an UPDATE (reconciliation
-- and audit never see a rewritten figure).
-- ---------------------------------------------------------------------
CREATE TABLE payments (
    id              UUID PRIMARY KEY DEFAULT uuidv7(),
    sale_id         UUID          NOT NULL REFERENCES sales (id),
    method          VARCHAR(20)   NOT NULL CHECK (method IN ('CASH', 'CARD')),
    amount          NUMERIC(12,2) NOT NULL CHECK (amount > 0),
    -- Cash drawer accounting: what the customer handed over; for CARD
    -- rows it equals `amount` (no cash involved).
    amount_received NUMERIC(12,2) NOT NULL CHECK (amount_received >= amount),
    -- change_due = amount_received - amount; >= 0 enforced by the check above.
    change_due      NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (change_due >= 0),
    -- External reference (card terminal slip, transfer ID); nullable for cash.
    reference       VARCHAR(100),
    paid_at         TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    created_by      UUID          NOT NULL REFERENCES users (id),
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX ix_payments_sale    ON payments (sale_id);
CREATE INDEX ix_payments_paid_at ON payments (paid_at DESC);

-- Immutability.trigger: the ledger is append-only.
CREATE OR REPLACE FUNCTION forbid_payment_mutation() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'payments ledger is immutable: % blocked', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_payments_immutable
    BEFORE UPDATE OR DELETE ON payments
    FOR EACH ROW EXECUTE FUNCTION forbid_payment_mutation();

-- ---------------------------------------------------------------------
-- Phase 8: `stock_movements` immutability was already enforced at the
-- application level (Phase 6); the DB now guarantees it too, because
-- both ledgers are part of the same financial audit story.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION forbid_stock_movement_mutation() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'stock_movements ledger is immutable: % blocked', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_stock_movements_immutable
    BEFORE UPDATE OR DELETE ON stock_movements
    FOR EACH ROW EXECUTE FUNCTION forbid_stock_movement_mutation();

-- ---------------------------------------------------------------------
-- Phase 11 (Step 27): store settings — a single row (the shop is one
-- physical store, so the primary key is a constant TRUE). Nullable columns partly seeded from
-- env-equivalent defaults; ADMIN can update them at runtime, no code
-- change needed. Secrets (DB passwords, etc.) NEVER live here.
-- ---------------------------------------------------------------------
CREATE TABLE store_settings (
    id                   BOOLEAN PRIMARY KEY DEFAULT TRUE, -- singleton row
    store_name           VARCHAR(120)  NOT NULL,
    address              VARCHAR(255),
    phone                VARCHAR(40),
    email                VARCHAR(255),
    currency             VARCHAR(3)    NOT NULL DEFAULT 'EUR'
                         CHECK (char_length(currency) = 3),
    -- IANA zone, e.g. 'Europe/Paris'; drives daily/monthly report grouping.
    -- Format validated in the service (ZoneId.of) — DB check kept loose so
    -- new zones never require a migration.
    time_zone            VARCHAR(60)   NOT NULL DEFAULT 'STORE_TIMEZONE',
    receipt_footer       VARCHAR(255),
    low_stock_threshold  INTEGER       NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
    -- Checkout guard (Step 27): max per-line discount percentage.
    max_discount_percent INTEGER       NOT NULL DEFAULT 100 CHECK (max_discount_percent BETWEEN 0 AND 100),
    version              BIGINT        NOT NULL DEFAULT 0,
    created_at           TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT singleton CHECK (id IS TRUE)
);

-- Seed (Step 27: "app configurable without code changes").
INSERT INTO store_settings (id, store_name, currency, time_zone)
VALUES (TRUE, 'My Store', 'EUR', 'STORE_TIMEZONE');

-- ---------------------------------------------------------------------
-- Steps 26 + 28: audit log of sensitive actions (user administration,
-- settings changes, sale cancellations). Append-only like the ledgers.
-- ---------------------------------------------------------------------
CREATE TABLE audit_log (
    id          UUID PRIMARY KEY DEFAULT uuidv7(),
    actor_id    UUID          NOT NULL REFERENCES users (id),
    action      VARCHAR(60)   NOT NULL,                -- e.g. USER_CREATED, SALE_CANCELLED
    entity_type VARCHAR(40)   NOT NULL,                -- USER, SETTINGS, SALE, ...
    entity_id   UUID,                                  -- nullable: settings has no UUID id
    details     VARCHAR(500),
    created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX ix_audit_action_time ON audit_log (action, created_at DESC);
CREATE INDEX ix_audit_actor_time  ON audit_log (actor_id, created_at DESC);
CREATE INDEX ix_audit_entity      ON audit_log (entity_type, entity_id);

-- ---------------------------------------------------------------------
-- Phase 12/Phase 10 support: dashboard queries filter on status first
-- and time second; the composite matches the access pattern (Step 30:
-- "identify expensive queries") without relying on.
-- ---------------------------------------------------------------------
CREATE INDEX ix_sales_status_created ON sales (status, created_at DESC);
