package com.store.management.sales;

/**
 * Sale lifecycle (Step 21). Cancellation is a terminal state — cancelled
 * sales are preserved with their audit trail (cancelled_by/at, reason) and
 * never physically deleted.
 */
public enum SaleStatus {
    COMPLETED,
    CANCELLED
}
