-- V5__merge_stock_manager_into_manager.sql — Clothes Management Application
-- The STOCK_MANAGER role is folded into MANAGER: the staff model is now
-- ADMIN / MANAGER / CASHIER. Existing accounts keep their full access
-- (MANAGER already had every STOCK_MANAGER permission on the wire).
UPDATE users SET role_code = 'MANAGER' WHERE role_code = 'STOCK_MANAGER';

-- The role catalog row goes away with the role; the FK guard makes sure
-- no user still references it (the UPDATE above ran first).
DELETE FROM roles WHERE code = 'STOCK_MANAGER';
