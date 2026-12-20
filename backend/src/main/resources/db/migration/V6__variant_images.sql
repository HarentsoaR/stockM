-- =====================================================================
-- V6__variant_images.sql — Clothes Management Application
-- Per-variant product photos: a colour variant can carry its own image
-- (the product image stays the fallback). The DB keeps the relative path
-- under the external storage root; the file itself lives on disk.
-- =====================================================================

ALTER TABLE product_variants ADD COLUMN image_path VARCHAR(255);
