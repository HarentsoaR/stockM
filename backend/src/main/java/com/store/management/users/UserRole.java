package com.store.management.users;

/** Staff roles (Step 6, Phase 22 merge). Stored as role code in users.role_code. */
public enum UserRole {
    /** Full application administration. */
    ADMIN,
    /** Inventory, products, sales, reports, permitted user operations. */
    MANAGER,
    /** Sales and permitted sales-history access. */
    CASHIER
}
