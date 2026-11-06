package com.store.management.inventory;

/**
 * Stock movement types (Step 13). Only types that match the real
 * business process; every type fixes its direction:
 * IN — INITIAL_ENTRY, PURCHASE_ENTRY, MANUAL_INCREASE, CUSTOMER_RETURN (restock)
 * OUT — MANUAL_DECREASE, SALE
 */
public enum MovementType {
    INITIAL_ENTRY,
    PURCHASE_ENTRY,
    MANUAL_INCREASE,
    MANUAL_DECREASE,
    SALE,
    CUSTOMER_RETURN;

    /** True when the movement increases the stock balance. */
    public boolean isInbound() {
        return switch (this) {
            case INITIAL_ENTRY, PURCHASE_ENTRY, MANUAL_INCREASE, CUSTOMER_RETURN -> true;
            case MANUAL_DECREASE, SALE -> false;
        };
    }

    /** User-selectable types for the stock-in endpoint. */
    public static boolean isEntryType(MovementType type) {
        return type == INITIAL_ENTRY || type == PURCHASE_ENTRY;
    }

    /** User-selectable types for the manual adjustments endpoint. */
    public static boolean isAdjustmentType(MovementType type) {
        return type == MANUAL_INCREASE || type == MANUAL_DECREASE;
    }
}
