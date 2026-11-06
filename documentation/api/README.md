# API Conventions (Step 4 — implémenté)

## Versioning
- Base path: `/api/v1`.

## Réponses de succès
- Ressource seule: `ProductDto`, `UserView`, …
- Liste paginée: `PageResponse<T>` — `items`, `page` (0-based), `size`, `totalElements`, `totalPages`.
- Paramètres standard: `page`, `size` (max 200 via `PageUtils`), `sort=field,direction`.
- Création: HTTP 201 + ressource. Mutation sans corps utile: HTTP 204.

## Format d'erreur unique (GlobalExceptionHandler)
```json
{
  "timestamp": "2026-11-05T10:15:30Z",
  "httpStatus": 409,
  "errorCode": "PRODUCT_NAME_ALREADY_USED",
  "message": "Product name 'X' already exists.",
  "path": "/api/v1/products",
  "fieldErrors": []
}
```
- Codes: `VALIDATION_FAILED`, `BAD_REQUEST`, `INVALID_REQUEST`, `RESOURCE_NOT_FOUND`,
  `PRODUCT_NAME_ALREADY_USED`, `MODEL_ALREADY_USED`, `COLOR_ALREADY_USED`, `SIZE_ALREADY_USED`,
  `CATEGORY_CODE_ALREADY_USED`, `REFERENCE_ALREADY_USED`, `LAST_ADMIN_PROTECTED`, `USERNAME_ALREADY_USED`,
  `STOCK_INSUFFICIENT`, `STOCK_CHANGED_WHILE_CHECKOUT`, `PRICE_OVERRIDE_INVALID`, `DUPLICATE_VARIANT_LINE`,
  `ALREADY_CANCELLED`, `INVALID_MOVEMENT_TYPE`, `IMAGE_TYPE_NOT_SUPPORTED` (415), `IMAGE_TOO_LARGE` (413),
  `CONFLICT` (intégrité DB), `UNAUTHENTICATED`, `ACCESS_DENIED`, `INTERNAL_ERROR`.
- Jamais de stack trace ni de détail de base de données côté client.

## Authentification (Step 7)
- Sessions HTTP (cookie `JSESSIONID`, HttpOnly), CSRF double-submit (cookie `XSRF-TOKEN` + header `X-XSRF-TOKEN`).
- Flux: `GET /api/v1/auth/csrf` → `POST /api/v1/auth/login` → cookie de session pour le reste.
- **Toute requête mutante** (POST/PUT/PATCH) exige le header. Les GET n'en exigent pas.
- Le login fait une rotation de session (`changeSessionId`) — anti-fixation.
- Échec de login: même message pour mot de passe ou utilisateur inconnu (pas de leak).

## Autorisation (Step 8) — matrice de départ
| Opération | ADMIN | MANAGER | STOCK_MANAGER | CASHIER |
|---|---|---|---|---|
| Lire catalogue/inventaire | ✅ | ✅ | ✅ | ✅ |
| Écrire produits/variants | ✅ | ✅ | ✅ | ❌ |
| Données de référence (modèles, couleurs, tailles, catégories) | ✅ | ✅ | ✅ | ❌ |
| Administration des utilisateurs | ✅ | ❌ | ❌ | ❌ |
| Stock-in / ajustements manuels | ✅ | ✅ | ✅ | ❌ |
| Checkout (vente) | ✅ | ✅ | ❌ | ✅ |
| Annulation d'une vente | ✅ | ✅ | ❌ | ❌ |
| Voir une vente | ✅* | ✅ | ✅ | ses ventes seulement |
| Upload/remplacer image produit | ✅ | ✅ | ✅ | ❌ |

\* ADMIN/MANAGER/STOCK_MANAGER voient toutes les ventes ; le caissier voit uniquement les siennes (règle d'objet).

## Phases 5-7 — nouveaux endpoints (Steps 12-21)

### Images produit (Step 12)
- `POST /api/v1/products/{productId}/image` — multipart `file` (JPEG/PNG/WEBP, max 5 Mo,
  vérification magic bytes, nom généré côté serveur), remplace l'existant en supprimant l'ancien fichier.
- `GET /api/v1/products/{productId}/image` — binaire avec le bon content-type (404 si aucune image).
- `DELETE /api/v1/products/{productId}/image` — idempotent, 204.

### Inventaire (Steps 13-16)
- `POST /api/v1/inventory/stock-in` — `{variantId, movementType? (INITIAL_ENTRY|PURCHASE_ENTRY, défaut PURCHASE_ENTRY), quantity>=1, source?, note?}` → 201 + vue du mouvement.
- `POST /api/v1/inventory/adjustments` — `{variantId, movementType (MANUAL_INCREASE|MANUAL_DECREASE), quantity>=1, reason (obligatoire)}` → 201.
- `GET /api/v1/inventory/movements` — paginé, filtres `variantId, type, direction, saleId, dateFrom, dateTo` (ISO instants).
- `GET /api/v1/inventory/variants/{variantId}/movements` — paginé, plus récent d'abord.
- `GET /api/v1/inventory` — écran de stock paginé : `search, categoryId, modelId, colorId, sizeId, stockStatus=IN_STOCK|OUT_OF_STOCK|ALL, includeArchived`.
- `GET /api/v1/inventory/low-stock?threshold=5` — variants actifs restants sous le seuil.

### Ventes (Steps 17-21)
- `GET /api/v1/sales/catalog` — catalogue POS paginé : **uniquement variants actifs avec stock > 0** (+ mêmes filtres).
- `POST /api/v1/sales/checkout` — `{items:[{variantId, quantity, unitPrice?}], paymentMethod? (CASH|CARD, défaut CASH), idempotencyKey (obligatoire, unique)}`
  → **201** première fois, **200** sur replay avec la même clé (la vente originale est retournée, jamais dupliquée).
  - Le backend est la seule référence de prix : `unitPrice` est un **override à la baisse uniquement** (`PRICE_OVERRIDE_INVALID` sinon).
  - Totaux recalculés (`subtotal`, `totalDiscount`, `total`), snapshots figés par ligne (nom, référence, catégorie, modèle, couleur, taille, prix, réduction).
  - Déduction de stock atomique `UPDATE … WHERE stock >= qty RETURNING` + mouvements `SALE` dans la même transaction — toute insuffisance → **409 `STOCK_CHANGED_WHILE_CHECKOUT`** global (tout rollback).
- `GET /api/v1/sales/{saleId}` — détail figé (403 pour un caissier sur une vente étrangère).
- `POST /api/v1/sales/{saleId}/cancel` — `{reason}` ADMIN/MANAGER seulement ; une seule fois (`ALREADY_CANCELLED` 409) ; le stock est restitué via des mouvements `CUSTOMER_RETURN` liés à la vente ; la vente originale et son audit restent inaltérés.

### Paiements et reçus (Steps 22-23, Phases 8)
- `POST /api/v1/sales/checkout` accepte en plus : `cashReceived` (espèces remises ;
  CASH exige `cashReceived ≥ total`, sinon **409 `PAYMENT_INSUFFICIENT`** ; défaut = total exact),
  `paymentReference` (référence terminal/reçu externe). `changeDue = cashReceived - total`
  est calculé par le serveur; CARD règle le montant exact (monnaie 0).
  → la réponse contient `payments[0].{amount, amountReceived, changeDue, reference, paidAt, method}`.
  La ligne `payments` est commitée **dans la transaction de la vente** (jamais de vente réglée sans paiement).
- `GET /api/v1/sales/{saleId}/receipt` — reçu PDF A6 (105×148 mm, PDFBox), règle de lecture =
  celle de la vente. Régénéré paresseusement depuis les snapshots immuables si le fichier
  a disparu (`STORAGE_ROOT/receipts/<saleId>.pdf`, hors JAR). Le nom de fichier est basé sur l'ID interne.
- Plafond de remise (Step 27) : toute ligne dont la réduction dépasse
  `store_settings.max_discount_percent` est refusée (**409 `DISCOUNT_LIMIT_EXCEEDED`**).

### Historique des ventes (Step 24, Phase 9)
- `GET /api/v1/sales` — historique paginé (résumés **sans lignes d'articles**) :
  filtres `saleNumberLike, dateFrom, dateTo, cashierId, paymentMethod, status, minTotal, maxTotal`.
  Un caissier est **forcé côté serveur** à ses propres ventes.
- `GET /api/v1/sales/{saleId}/items` — lignes figées d'une vente (même RBAC que le détail).

### Dashboard et rapports (Step 29, Phase 10) — ADMIN/MANAGER
- `GET /api/v1/dashboard/summary` — compteurs du jour + `revenueToday` (= Σ `total`
  des ventes **COMPLETED** seulement ; CANCELLED exclu du revenu mais compté),
  `discountsToday`, `averageTicket` + fuseau utilisé.
- `GET /api/v1/dashboard/daily?days=14`, `/monthly?months=12`, `/last-12-months` —
  séries agrégées **en SQL** (jamais en mémoire), regroupées au fuseau boutique
  (`store_settings.time_zone`, sinon `STORE_TIMEZONE`).
- `GET /api/v1/dashboard/top-products?limit=5` — meilleurs ventes sur ventes complétées.
- `GET /api/v1/dashboard/low-stock` — délègue au seuil des paramètres boutique.
- Définition métier : les ventes totales (`sales.total`) ne sont **jamais** mélangées
  avec le cash réellement reçu (`payments.amount_received`).

### Paramètres boutique et audit (Steps 27/28, Phase 11)
- `GET /api/v1/settings` / `PUT /api/v1/settings` — ADMIN seulement (audit `SETTINGS_UPDATED`).
  Valide le fuseau IANA, la devise (3 lettres) et les bornes 0-100.
- `GET /api/v1/config` — configuration **publique** (tout utilisateur authentifié) :
  nom/Adresse/devise/pied de reçu — aucun secret, aucune donnée éditable.
- `GET /api/v1/audit-log` — fil des actions sensibles (ADMIN, plus récent d'abord) :
  `USER_CREATED`, `USER_UPDATED`, `PASSWORD_RESET`, `SETTINGS_UPDATED`, `SALE_CANCELLED`.

### Numérotation fiable des ventes
- `saleNumber` = `S-<année>-<sequence sur 6 chiffres>` généré par une SEQUENCE PostgreSQL (`sale_number_seq`) — unique même sous concurrence.
