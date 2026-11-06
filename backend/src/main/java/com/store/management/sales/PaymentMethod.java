package com.store.management.sales;

/**
 * Payment methods accepted at checkout (Step 20). The shop currently
 * records a single PAID payment at confirmation; split/refunds come with
 * the dedicated payment endpoints (Phase 8).
 */
public enum PaymentMethod {
    CASH,
    CARD
}
