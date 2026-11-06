-- =====================================================================
-- V2__seed_reference_data.sql — roles + product catalog master data.
-- Seeded ONCE on first application; all rows use uuidv7() IDs so that
-- the application can reference them by code/name deterministically.
--
-- IMPORTANT: the first administrator is NOT created here. It is created
-- at application startup from the external ADMIN_BOOTSTRAP_PASSWORD
-- environment variable (see AdminBootstrapper) — no credentials in Git.
-- =====================================================================

-- ------------------------- Roles (Step 6) ---------------------------
INSERT INTO roles (code, name) VALUES
    ('ADMIN',         'Administrateur'),
    ('MANAGER',       'Responsable'),
    ('CASHIER',       'Caisse'),
    ('STOCK_MANAGER', 'Responsable stock');

-- ---------------------- Categories (Step 9) -------------------------
INSERT INTO product_categories (code, name, description, size_system, allows_color, sort_order) VALUES
    ('UPPER_BODY',   'Haut du corps',  'T-shirt, chemise, blouse, débardeur, polo, camisole, crop top, tube top, halter top, pull…', 'CLOTHING', TRUE,  1),
    ('LOWER_BODY',   'Bas du corps',   'Pantalon, jean, short, jogging, jupe…',                                                      'CLOTHING', TRUE,  2),
    ('SHOES',        'Chaussures',     'Chaussures, bottes, talons, baskets, escarpins… (taille de chaussures)',                      'SHOE',     TRUE,  3),
    ('SETS',         'Ensembles',      'Ensemble assorti, ensemble deux-pièces, survêtement…',                                        'CLOTHING', TRUE,  4),
    ('ACCESSORY',    'Accessoires',    'Sacs à main et autres accessoires — généralement sans taille',                                'NONE',     TRUE,  5);

-- ------------------------ Models (Step 9) ---------------------------
-- name pattern: category code, human readable name
INSERT INTO product_models (category_id, name)
SELECT c.id, m.name
FROM product_categories c
JOIN (VALUES
    ('UPPER_BODY', 'T-shirt'), ('UPPER_BODY', 'Chemise'),     ('UPPER_BODY', 'Blouse'),
    ('UPPER_BODY', 'Débardeur'), ('UPPER_BODY', 'Polo'),      ('UPPER_BODY', 'Camisole'),
    ('UPPER_BODY', 'Crop top'),  ('UPPER_BODY', 'Tube top'),  ('UPPER_BODY', 'Halter top'),
    ('UPPER_BODY', 'Pull'),
    ('LOWER_BODY', 'Pantalon'), ('LOWER_BODY', 'Jean'),        ('LOWER_BODY', 'Short'),
    ('LOWER_BODY', 'Jogging'),  ('LOWER_BODY', 'Jupe'),
    ('SHOES',      'Chaussures'),('SHOES',      'Boots'),      ('SHOES',      'Talons'),
    ('SHOES',      'Baskets'),   ('SHOES',      'Escarpins'),
    ('SETS',       'Ensemble 2-pièces'), ('SETS', 'Survêtement'), ('SETS', 'Ensemble assorti'),
    ('ACCESSORY',  'Sac à main')
) AS m (category_code, name) ON m.category_code = c.code;

-- ------------------------- Colors (Step 9) --------------------------
INSERT INTO colors (name) VALUES
    ('Noir'), ('Blanc'), ('Rouge'), ('Bleu'),
    ('Vert'), ('Rose'), ('Beige'), ('Gris'),
    ('Orange'), ('Marron'), ('Jaune'), ('Violet');


-- ------------------------- Sizes (Step 9) ---------------------------
INSERT INTO sizes (system_code, label, sort_order) VALUES
    ('CLOTHING', 'XS',  1), ('CLOTHING', 'S',   2), ('CLOTHING', 'M',   3),
    ('CLOTHING', 'L',   4), ('CLOTHING', 'XL',  5), ('CLOTHING', 'XXL', 6),
    ('CLOTHING', '3XL', 7),
    ('SHOE', '30',  1), ('SHOE', '31',  2), ('SHOE', '32',  3), ('SHOE', '33',  4),
    ('SHOE', '34',  5), ('SHOE', '35',  6), ('SHOE', '36',  7), ('SHOE', '37',  8),
    ('SHOE', '38',  9), ('SHOE', '39', 10), ('SHOE', '40', 11), ('SHOE', '41', 12),
    ('SHOE', '42', 13), ('SHOE', '43', 14), ('SHOE', '44', 15), ('SHOE', '45', 16),
    ('SHOE', '46', 17), ('SHOE', '47', 18), ('SHOE', '48', 19);
