package com.store.management.users;

/** Starter roles (Step 6). Stored as role code in users.role_code. */
public enum UserRole {
    /** Full application administration. */
    ADMIN,
    /** Inventory, sales, reports, permitted user operations. */
    MANAGER,
    /** Sales and permitted sales-history access. */
    CASHIER,
    /** Product and inventory operations. */
    STOCK_MANAGER
}
