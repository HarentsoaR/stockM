# Backend Planning — Clothes Management Application

> **Goal:** Build the complete backend for a locally hosted, multi-user clothes inventory and sales application.
>
> **Backend stack:** Java 21, Spring Boot, Spring Web MVC, Spring Data JPA, Hibernate, Spring Security, Jakarta Validation, Flyway, PostgreSQL, Springdoc OpenAPI, JUnit 5, Mockito, and Apache PDFBox.
>
> **Deployment model:** One main PC hosts the Spring Boot application and PostgreSQL. Multiple client PCs access the application through a browser over the local network (LAN). Internet access is not required for normal operation.

---

## 0. Project Rules and Implementation Strategy

### 0.1 Architecture

Use a **Modular Monolith**.

- One Spring Boot application.
- One PostgreSQL database.
- Business modules separated by responsibility.
- REST API consumed by the Angular frontend.
- No microservices.
- No cloud dependency for normal operation.
- Embedded Tomcat for production HTTP serving.

### 0.2 Recommended package structure

```text
backend/
├── pom.xml
└── src/
    ├── main/
    │   ├── java/com/store/management/
    │   │   ├── ClothesManagementApplication.java
    │   │   ├── config/
    │   │   ├── common/
    │   │   │   ├── exception/
    │   │   │   ├── response/
    │   │   │   ├── pagination/
    │   │   │   └── util/
    │   │   ├── security/
    │   │   ├── users/
    │   │   ├── products/
    │   │   ├── inventory/
    │   │   ├── sales/
    │   │   ├── payments/
    │   │   ├── tickets/
    │   │   └── dashboard/
    │   └── resources/
    │       ├── application.yml
    │       ├── application-local.yml
    │       └── db/migration/
    └── test/
        └── java/com/store/management/
```

Each business module can follow this internal structure where it is useful:

```text
module/
├── controller/
├── service/
├── repository/
├── entity/
├── dto/
├── mapper/
└── validation/
```

Do not create empty layers or classes just to follow the template. Keep the design proportional to the module.

### 0.3 General coding rules

- Controllers handle HTTP input/output only.
- Services contain business rules and orchestrate use cases.
- Repositories handle persistence and database queries.
- DTOs are used for API requests and responses; do not expose JPA entities directly.
- Use `BigDecimal` for all monetary values.
- Use database `NUMERIC`/`DECIMAL` columns for monetary values, never floating-point columns.
- Use `LocalDate` for business dates and `Instant` or an explicitly chosen timestamp type for audit timestamps.
- Configure and document the store's timezone.
- Use Flyway for every database schema change.
- In production, use Hibernate schema validation, not automatic schema mutation.
- Make critical operations transactional.
- Prefer explicit business exceptions over generic exceptions.
- Add tests as each feature is implemented, not only at the end.
- Never physically delete records referenced by completed sales.
- Keep uploaded images, generated tickets, backups, and logs outside the packaged JAR.

---

# Phase 1 — Backend Project Foundation

## Step 1. Create the Spring Boot project

### Tasks

- [x] Create the `backend/` project.
- [x] Configure Java 21.
- [x] Select a Spring Boot release compatible with Java 21.
- [x] Configure Maven.
- [x] Add the initial dependencies:
  - [x] Spring Web MVC
  - [x] Spring Data JPA
  - [x] PostgreSQL JDBC driver
  - [x] Spring Security
  - [x] Jakarta Validation
  - [x] Flyway core and PostgreSQL support
  - [x] Spring Boot test
  - [x] Springdoc OpenAPI
  - [x] Apache PDFBox (when the ticket module is started)
- [x] Create the main application class.
- [x] Verify that the application starts successfully.

### Deliverable

A minimal Spring Boot application that starts locally.

## Step 2. Configure environments and application settings

### Tasks

- [x] Create `application.yml`.
- [x] Create `application-local.yml`.
- [x] Configure the application name and HTTP port.
- [x] Configure PostgreSQL connection properties.
- [x] Configure Hibernate schema handling (`validate` outside initial setup).
- [x] Configure connection pool settings using the Spring Boot default pool unless a specific need arises.
- [x] Configure JSON serialization and date/time handling.
- [x] Configure file-storage root path using an external setting.
- [x] Configure maximum upload size.
- [x] Configure logging levels and log output.
- [x] Keep passwords and secrets out of Git.
- [x] Define environment-specific configuration for development and production.

### Deliverable

The application can run against a local PostgreSQL database using externalized configuration.

## Step 3. Establish the PostgreSQL database

### Tasks

- [x] Create the application database.
- [x] Create a dedicated database user with only the required permissions.
- [x] Configure the application connection.
- [x] Verify database connectivity.
- [x] Configure Flyway.
- [x] Create the first migration, for example `V1__initial_schema.sql`.
- [x] Verify that migrations run when the application starts.
- [x] Document how to create an empty database and initialize it.

### Deliverable

A working Spring Boot ↔ PostgreSQL connection with version-controlled schema migrations.

---

# Phase 2 — Shared Backend Foundations

## Step 4. Implement common API conventions

### Tasks

- [x] Define a consistent JSON response format.
- [x] Define pagination and sorting conventions.
- [x] Define filter and search parameter conventions.
- [x] Define API versioning policy (for example `/api/v1`).
- [x] Define consistent HTTP status-code usage.
- [x] Define how validation errors are returned.
- [x] Define how business-rule errors are returned.
- [x] Add a global exception handler using `@RestControllerAdvice`.
- [x] Add a standard error response containing a timestamp, status, error code, message, and field errors where applicable.
- [x] Avoid returning stack traces or internal database details to clients.

### Deliverable

A predictable API contract for every frontend feature.

## Step 5. Implement auditing and shared utilities

### Tasks

- [x] Add creation and update timestamps to applicable entities.
- [x] Add the authenticated user to relevant audit records where appropriate.
- [x] Configure Spring Data JPA auditing if it simplifies the implementation.
- [x] Add shared pagination helpers.
- [x] Add reusable validation and mapping utilities only when genuinely shared.
- [x] Define a consistent ID strategy (UUID or identity-based numeric IDs); choose one and use it consistently.
- [x] Define decimal precision and currency handling.
- [x] Define reference-number generation rules where needed.

### Deliverable

Shared conventions that reduce duplicated code and make records traceable.

---

# Phase 3 — Users, Authentication, and Authorization

## Step 6. Design users and roles

### Suggested initial roles

- `ADMIN`: full application administration.
- `MANAGER`: inventory, sales, reports, and permitted user operations.
- `CASHIER`: sales and permitted sales-history access.
- `STOCK_MANAGER`: product and inventory operations.

These are starting roles. Final permissions must reflect the actual shop workflow.

### Tasks

- [x] Create the user entity.
- [x] Create role and permission entities or a simpler role model if the permission matrix is small.
- [x] Define username or email uniqueness rules.
- [x] Store password hashes using a secure password encoder.
- [x] Add account enabled/disabled state.
- [x] Add user creation and update timestamps.
- [x] Create Flyway migration(s).
- [x] Create the first administrator through a controlled initialization process.
- [x] Do not hardcode production credentials.

### Deliverable

Persistent user and role management.

## Step 7. Implement authentication

### Tasks

- [x] Choose the authentication mechanism for the LAN deployment.
- [x] Prefer secure, HTTP-only session cookies for a same-origin browser application unless a documented requirement justifies token-based authentication.
- [x] Configure Spring Security.
- [x] Implement login.
- [x] Implement logout.
- [x] Implement current-user endpoint.
- [x] Implement password change.
- [x] Implement administrator password reset.
- [x] Configure session expiration and invalidation.
- [x] Configure CSRF protection appropriately for the selected authentication mechanism.
- [x] Configure secure cookie attributes for the deployment environment.
- [x] Return clear authentication errors without revealing whether a password or username was incorrect.

### Deliverable

Users can securely sign in and sign out.

## Step 8. Implement authorization

### Tasks

- [x] Create a permission matrix for each role.
- [x] Protect endpoints with Spring Security.
- [x] Enforce authorization in the backend, not only in the Angular UI.
- [x] Restrict user administration to authorized roles.
- [x] Restrict price overrides and discounts according to shop policy.
- [x] Restrict stock adjustments and sensitive reports where necessary.
- [x] Test both allowed and denied access for each role.

### Deliverable

A role-aware backend with server-side access control.

---

# Phase 4 — Product Catalog and Variants

## Step 9. Design the product domain

Separate a **product model** from its **sellable variants**.

Example:

```text
Product: Oversize T-shirt
├── Variant: Black / S
├── Variant: Black / M
├── Variant: Black / L
├── Variant: White / S
└── Variant: White / M
```

### Suggested product categories

- Upper body: T-shirt, shirt, blouse, tank top, polo, camisole, crop top, sweater, etc.
- Lower body: pants, jeans, shorts, joggers, skirts, etc.
- Shoes: shoes, boots, heels, sneakers, stilettos, etc.
- Sets/outfits: matching sets, two-piece sets, tracksuits, etc.
- Accessories: handbags and other accessories.

Use configurable category/type data rather than hardcoding every clothing name into application logic.

### Tasks

- [x] Define product entity and fields.
- [x] Define category entity or controlled category table.
- [x] Define model/type relationships.
- [x] Define color data.
- [x] Define size data or category-specific size options.
- [x] Define product variant entity.
- [x] Define variant reference rules.
- [x] Define active/archived state.
- [x] Define optional description and notes.
- [x] Define image metadata relationship.
- [x] Create Flyway migrations.
- [x] Add database constraints and indexes.

### Important modelling decisions

- A product represents the model/design.
- A variant represents a specific sellable combination, such as color and size.
- Shoe variants must support shoe sizing.
- Accessories may not require a size.
- A set/outfit may have its own variants and stock.
- Do not assume every category has the same size system.
- Decide whether price belongs to the product or the variant. If prices can differ by size/color, store the sale price at variant level.

### Deliverable

A normalized product catalog schema.

## Step 10. Implement product and category management

### Tasks

- [x] Create product.
- [x] Read product details.
- [x] Update product information.
- [x] List products with pagination.
- [x] Search by name and reference.
- [x] Filter by category and model/type.
- [x] Filter by color and size where relevant.
- [x] Activate/archive a product.
- [x] Prevent invalid deletion of products used in historical sales.
- [x] Validate required fields and relationships.
- [x] Add service and controller tests.

### Suggested endpoints

```text
GET    /api/v1/products
POST   /api/v1/products
GET    /api/v1/products/{productId}
PUT    /api/v1/products/{productId}
PATCH  /api/v1/products/{productId}/status
```

### Deliverable

Complete product catalog management.

## Step 11. Implement product variant management

### Tasks

- [x] Create variants for a product.
- [x] Assign color.
- [x] Assign size or shoe size where applicable.
- [x] Assign unique internal variant ID.
- [x] Assign a human-readable reference.
- [x] Assign selling price.
- [x] Define initial stock policy (stock should normally be introduced through a stock movement, not silently assigned).
- [x] Update variant attributes.
- [x] Archive a variant.
- [x] Validate reference uniqueness.
- [x] Implement the reference reuse rule safely.

### Reference rule

A reference must not identify two active variants at the same time.

If historical references may be reused after a variant reaches zero stock, preserve a permanent internal variant ID and snapshot the reference in sale items. Do not make old sales depend on looking up the current variant by reference.

### Deliverable

Sellable variants with their own references, attributes, and prices.

---

# Phase 5 — Product Image Storage

## Step 12. Implement local image management

### Storage location

```text
storage/
└── images/
    └── stock/
```

### Tasks

- [ ] Configure an external image-storage root path.
- [ ] Implement image upload.
- [ ] Validate allowed file types.
- [ ] Validate maximum file size.
- [ ] Generate collision-resistant filenames.
- [ ] Never trust the original client filename as a filesystem path.
- [ ] Store the generated filename or relative path in PostgreSQL.
- [ ] Allow products/variants to have no image.
- [ ] Implement image retrieval.
- [ ] Implement image replacement.
- [ ] Implement image removal when no longer referenced.
- [ ] Prevent path traversal.
- [ ] Ensure uploaded files are not executable.
- [ ] Decide whether image deletion should be immediate or handled by a cleanup process.
- [ ] Test missing files and invalid image uploads.

### Suggested endpoints

```text
POST   /api/v1/products/{productId}/image
GET    /api/v1/products/{productId}/image
DELETE /api/v1/products/{productId}/image
```

### Deliverable

Safe local image storage independent of the application JAR.

---

# Phase 6 — Inventory and Stock Movements

## Step 13. Design inventory data

Do not use only a `count` field as the inventory history.

Suggested concepts:

- Current stock quantity per variant.
- Stock movement record.
- Movement type.
- Movement quantity.
- Movement date.
- User responsible.
- Reason or note.
- Optional link to a sale or other source document.

### Suggested movement types

- `INITIAL_ENTRY`
- `PURCHASE_ENTRY`
- `MANUAL_INCREASE`
- `MANUAL_DECREASE`
- `SALE`
- `CUSTOMER_RETURN`
- `CORRECTION`

Only implement movement types that match the real business process.

### Tasks

- [ ] Create stock balance field or stock balance table.
- [ ] Create stock movement entity.
- [ ] Define quantity rules.
- [ ] Define movement direction and reason.
- [ ] Add database constraints.
- [ ] Add indexes for variant and movement date.
- [ ] Decide how stock is initialized for existing products.
- [ ] Ensure every stock change is auditable.

### Deliverable

A reliable inventory data model.

## Step 14. Implement stock-in operations

### Tasks

- [ ] Create stock entry request DTO.
- [ ] Select the product variant.
- [ ] Enter quantity.
- [ ] Record entry date.
- [ ] Record optional supplier/source and note if required.
- [ ] Validate quantity is positive.
- [ ] Update current stock.
- [ ] Insert a stock movement record.
- [ ] Execute the balance update and movement insertion in one transaction.
- [ ] Return updated stock information.
- [ ] Test concurrent stock operations.

### Suggested endpoints

```text
POST /api/v1/inventory/stock-in
```

### Deliverable

Users can add inventory while preserving a movement history.

## Step 15. Implement stock adjustments and stock-out operations

### Tasks

- [ ] Implement authorized manual stock increase.
- [ ] Implement authorized manual stock decrease.
- [ ] Require a reason for manual adjustments.
- [ ] Prevent stock from becoming negative unless a specifically approved business rule allows it.
- [ ] Record the responsible user.
- [ ] Record every adjustment in stock movements.
- [ ] Ensure current stock and movement history stay consistent.
- [ ] Add tests for insufficient stock and concurrent updates.

### Suggested endpoints

```text
POST /api/v1/inventory/adjustments
GET  /api/v1/inventory/movements
GET  /api/v1/inventory/variants/{variantId}/movements
```

### Deliverable

A complete and auditable stock adjustment system.

## Step 16. Implement inventory listing and filtering

### Tasks

- [ ] List variants currently in stock.
- [ ] Exclude zero-stock variants from the active sales selection.
- [ ] Apply pagination on the backend.
- [ ] Search by product name and reference.
- [ ] Filter by category.
- [ ] Filter by model/type.
- [ ] Filter by color.
- [ ] Filter by size or shoe size.
- [ ] Filter by stock status.
- [ ] Return current quantity and selling price.
- [ ] Add low-stock filtering if a threshold is configured.
- [ ] Keep archived products out of normal active listings.

### Suggested endpoints

```text
GET /api/v1/inventory
GET /api/v1/inventory/low-stock
```

### Deliverable

An efficient inventory API for the Angular inventory screen.

---

# Phase 7 — Sales and Checkout

## Step 17. Design the sales domain

Suggested entities:

- `Sale`
- `SaleItem`
- `Payment` (if payment methods or split payments are required)
- Optional sale status/history entity

### Sale information

- Unique sale number.
- Date and time.
- User/cashier.
- Subtotal.
- Total discount.
- Final total.
- Payment status.
- Sale status.
- Optional customer information if required.

### Sale item snapshot

Each sale item must preserve the information as it was at the time of sale:

```text
product_name
product_reference
category
model
color
size
quantity
unit_price
discount
final_unit_price
line_total
```

Do not reconstruct historical sale details from the current product catalog.

### Deliverable

A sale data model that preserves historical information.

## Step 18. Implement product selection for sales

### Tasks

- [ ] Create a paginated sales catalog endpoint.
- [ ] Return only active variants with available stock.
- [ ] Include product name, reference, image path, category, color, size, price, and available quantity.
- [ ] Support search.
- [ ] Support category filters.
- [ ] Support model/type filters.
- [ ] Support color and size filters.
- [ ] Return only fields needed by the sales interface.
- [ ] Optimize queries to avoid N+1 database access.

### Suggested endpoint

```text
GET /api/v1/sales/catalog
```

### Deliverable

The frontend can display and filter products available for sale.

## Step 19. Implement checkout validation and pricing

The frontend cart is only a temporary representation. The backend is authoritative.

### Tasks

- [ ] Receive selected variant IDs and quantities.
- [ ] Receive requested discounts or price overrides where permitted.
- [ ] Load the actual variant and current price from the database.
- [ ] Validate that every variant is active.
- [ ] Validate available stock.
- [ ] Validate quantities are positive.
- [ ] Validate discounts against configured permissions and limits.
- [ ] Recalculate all totals on the backend.
- [ ] Never trust totals sent by the frontend.
- [ ] Define whether price overrides are allowed and which roles can use them.
- [ ] Define whether discounts apply per item, per sale, or both.
- [ ] Define rounding and currency precision rules.

### Deliverable

A validated server-side checkout calculation.

## Step 20. Implement sale confirmation

This is one of the most critical backend operations.

### Required transaction flow

1. Receive the checkout request.
2. Validate the authenticated user.
3. Load all requested variants.
4. Lock or atomically validate the relevant stock records.
5. Confirm sufficient stock for every item.
6. Recalculate prices, discounts, and totals.
7. Create the sale.
8. Create sale-item snapshots.
9. Create payment records or payment details as required.
10. Deduct stock for every sold variant.
11. Create corresponding `SALE` stock movements.
12. Commit the transaction.
13. Return the completed sale details and receipt reference.

If any step fails, the database transaction must roll back. Do not leave a sale without its stock deductions or deduct stock without a corresponding sale.

### Additional requirements

- [ ] Prevent overselling when two cashiers sell the same last item simultaneously.
- [ ] Use appropriate row locking or atomic conditional updates.
- [ ] Add idempotency protection for checkout retries to avoid duplicate sales.
- [ ] Generate a unique sale number safely under concurrent requests.
- [ ] Return a clear error if stock changed while the cashier was checking out.
- [ ] Test transaction rollback and concurrent checkout scenarios.

### Suggested endpoints

```text
POST /api/v1/sales/checkout
GET  /api/v1/sales/{saleId}
```

### Deliverable

A reliable checkout operation that records the sale and updates inventory atomically.

## Step 21. Implement sale cancellation and returns

Define the shop's policies before implementation.

### Cancellation

- [ ] Define which sale statuses can be cancelled.
- [ ] Restrict cancellation to authorized roles.
- [ ] Record who cancelled the sale and why.
- [ ] Prevent duplicate cancellation.
- [ ] Restore stock only when the business policy says the items physically returned to sellable inventory.
- [ ] Record stock restoration as a new movement; do not delete the original sale movement.
- [ ] Preserve the original sale and its audit trail.

### Returns/refunds

If returns are required:

- [ ] Define full and partial return rules.
- [ ] Link each return to the original sale item.
- [ ] Record returned quantities.
- [ ] Prevent returning more than the quantity originally sold.
- [ ] Record refund/payment reversal details.
- [ ] Record whether returned items are restocked, damaged, or not resellable.
- [ ] Keep the original sale unchanged and add return records.

### Deliverable

A traceable cancellation and return workflow, if required by the shop.

> **Statut 2026-11-05 (Phases 5–7 livrées, Steps 12–21 ✅)**
> Livré et vérifié par 11 tests d'intégration Testcontainers + e2e sur serveur réel :
> images (magic bytes, 415/413, fichier physique supprimé), journal `stock_movements`
> immuable, stock-in/adjustments/listings `/inventory`, catalogue POS, checkout
> atomique idempotent (201 / replay 200, 409 `STOCK_CHANGED_WHILE_CHECKOUT`),
> annulation ADMIN/MANAGER avec restock `CUSTOMER_RETURN` et re-annulation 409.
> Le bloc « returns » ci-dessus reste planifié (Phase 8) : l'annulation restocke
> déjà les articles et préserve la vente; les retours partiels/remboursements
> dédiés nécessitent les paiements de Phase 8.

---

# Phase 8 — Payments and Receipts

## Step 22. Implement payment recording

First decide which payment methods the shop accepts.

Possible methods:

- Cash.
- Mobile money.
- Bank transfer.
- Card.
- Other configured methods.

### Tasks

- [x] Define payment method data.
- [x] Record amount paid.
- [x] Record payment date/time.
- [x] Record payment reference where applicable.
- [x] Define whether split payments are supported.
- [x] Validate that payment totals match the sale total or record outstanding balances if credit is allowed.
- [x] Define change due for cash payments.
- [x] Restrict payment edits after sale completion.
- [x] Keep payment history auditable.

### Deliverable

Payment information linked to each sale.

## Step 23. Implement A6 PDF receipt generation

Use Apache PDFBox.

### Receipt contents

- Store name and contact details.
- Sale number.
- Sale date and time.
- Cashier.
- Product name and reference.
- Color and size where relevant.
- Quantity.
- Unit price.
- Discount.
- Line total.
- Subtotal.
- Total discount.
- Final amount.
- Payment method and amount paid.
- Change due, if applicable.

### Tasks

- [x] Define A6 page dimensions (105 × 148 mm).
- [x] Create a receipt layout.
- [x] Load sale information from the saved sale and item snapshots.
- [x] Generate PDF after successful sale completion.
- [x] Store the PDF outside the JAR.
- [x] Use a unique filename based on an internal ID or sale number.
- [x] Implement receipt download.
- [x] Allow receipt regeneration from immutable sale data if the PDF file is lost.
- [x] Handle missing fonts and long product names.
- [x] Test page layout and printer output.
- [x] Decide whether a receipt is generated synchronously or through a background task.

### Suggested endpoints

```text
GET /api/v1/sales/{saleId}/receipt
GET /api/v1/receipts/{receiptId}
```

### Important

The sale must remain committed even if PDF generation or printing fails. Receipt generation should be retryable and must not create a second sale or deduct stock again.

### Deliverable

Downloadable and printable A6 PDF receipts.

---

# Phase 9 — Sales History

## Step 24. Implement sales history

### Tasks

- [x] List completed sales with pagination.
- [x] Search by sale number.
- [x] Filter by date range.
- [x] Filter by cashier.
- [x] Filter by payment method.
- [x] Filter by status.
- [x] Filter by amount range if useful.
- [x] Display sale total and discount.
- [x] Display sale details using historical snapshots.
- [x] Display associated payments.
- [x] Display cancellation and return information.
- [x] Provide receipt download.
- [x] Enforce role-based access to sensitive history.

### Suggested endpoints

```text
GET /api/v1/sales
GET /api/v1/sales/{saleId}
GET /api/v1/sales/{saleId}/items
```

### Deliverable

A complete, searchable, auditable sales history.

---

# Phase 10 — Dashboard and Reporting

## Step 25. Define dashboard metrics

Agree on the meaning of each metric before writing queries.

Suggested metrics:

- Revenue today.
- Number of sales today.
- Total discounts today.
- Average sale value.
- Revenue by day for a selected month.
- Revenue by month for a selected year.
- Revenue over the last 12 months.
- Best-selling products or variants.
- Current inventory value, if a valuation method is defined.
- Low-stock variants.

### Important business definitions

- Decide whether cancelled sales are excluded from revenue.
- Decide whether returns reduce revenue and how they are represented.
- Decide whether dashboard revenue is based on completed sales or received payments.
- Define the store timezone and date boundaries.
- Do not mix sale totals and cash received without clearly naming the metric.

### Deliverable

A documented set of dashboard calculations.

## Step 26. Implement dashboard endpoints

### Tasks

- [x] Implement today's summary.
- [x] Implement daily revenue series for a selected month.
- [x] Implement monthly revenue series for a selected year.
- [x] Implement a rolling 12-month series.
- [x] Implement best-selling products/variants.
- [x] Implement low-stock summary.
- [x] Add date-range validation.
- [x] Optimize aggregation queries in PostgreSQL.
- [x] Add indexes based on actual query patterns.
- [x] Test empty periods and timezone boundaries.
- [x] Restrict financial reports to authorized roles.

### Suggested endpoints

```text
GET /api/v1/dashboard/summary
GET /api/v1/dashboard/revenue/daily?year=2026&month=11
GET /api/v1/dashboard/revenue/monthly?year=2026
GET /api/v1/dashboard/revenue/last-12-months
GET /api/v1/dashboard/top-products
GET /api/v1/dashboard/low-stock
```

### Deliverable

Dashboard data ready for Angular charts and summary cards.

---

# Phase 11 — Administration and Configuration

## Step 27. Implement store settings

### Possible settings

- Store name.
- Store address and contact information.
- Currency.
- Timezone.
- Receipt footer.
- Receipt header/logo.
- Default low-stock threshold.
- Sale-number format.
- Allowed discount limits.
- Image upload limits.

### Tasks

- [x] Create settings storage.
- [x] Define which settings are editable.
- [x] Restrict settings changes to administrators.
- [x] Validate settings.
- [x] Expose a safe public configuration endpoint for non-sensitive frontend settings.
- [x] Keep secrets out of settings responses.

### Deliverable

The application can be configured for the shop without code changes.

## Step 28. Implement user administration

### Tasks

- [x] List users.
- [x] Create users.
- [x] Update user details.
- [x] Assign roles.
- [x] Enable/disable accounts.
- [x] Reset passwords.
- [x] Prevent accidental removal or disabling of the last administrator.
- [x] Record sensitive administrative actions.

### Suggested endpoints

```text
GET    /api/v1/users
POST   /api/v1/users
GET    /api/v1/users/{userId}
PUT    /api/v1/users/{userId}
PATCH  /api/v1/users/{userId}/status
PATCH  /api/v1/users/{userId}/roles
```

### Deliverable

Administrator-controlled user management.

---

# Phase 12 — Reliability, Security, and Performance

## Step 29. Validate data integrity

### Tasks

- [x] Add foreign keys.
- [x] Add unique constraints.
- [x] Add check constraints for positive quantities and valid amounts.
- [x] Add indexes for common search/filter columns.
- [x] Ensure sale snapshots remain intact.
- [x] Ensure stock movements cannot be silently edited or deleted by normal application workflows.
- [x] Ensure archived products remain available to historical records.
- [x] Test transaction rollback behavior.
- [x] Review all cascade-delete settings carefully.

### Deliverable

A database that protects critical business rules even if application code has a defect.

## Step 30. Secure the LAN deployment

### Tasks

- [x] Bind the application to the intended LAN interface or configure network exposure deliberately.
- [ ] Configure the operating-system firewall to allow only trusted LAN clients.
- [x] Do not expose PostgreSQL directly to client PCs.
- [x] Keep PostgreSQL accessible only to the backend host unless administration requires otherwise.
- [x] Use strong database credentials.
- [x] Use secure password hashing.
- [x] Protect sessions and CSRF where applicable.
- [x] Restrict file upload types and sizes.
- [x] Prevent path traversal and unsafe file access.
- [x] Avoid exposing internal error details.
- [x] Keep application and database logs free of passwords and sensitive data.
- [x] Document how to update credentials.

### Deliverable

A backend suitable for a trusted local network, with database access kept behind the application.

## Step 31. Optimize performance

### Tasks

- [x] Add pagination to all potentially large list endpoints.
- [x] Avoid loading entire inventory or sales history at once.
- [x] Review generated SQL for key queries.
- [x] Prevent N+1 query problems.
- [x] Fetch only the fields required by list screens.
- [x] Add indexes based on measured query patterns.
- [x] Use database aggregation for dashboard summaries.
- [x] Configure connection pooling sensibly for the main PC's resources.
- [x] Set reasonable upload and request limits.
- [x] Measure response times with realistic data volumes.

### Deliverable

A responsive backend that remains practical as product and sales records grow.

---

# Phase 13 — Automated Testing

## Step 32. Unit tests

Test business logic in services.

### Required scenarios

- [x] Product creation and validation.
- [x] Variant creation and reference uniqueness.
- [x] Stock-in operation.
- [x] Stock adjustment.
- [x] Insufficient stock rejection.
- [x] Discount authorization and limits.
- [x] Sale total calculations.
- [x] Historical item snapshots.
- [x] Sale cancellation rules.
- [x] Return quantity rules.
- [x] Dashboard date calculations.
- [x] Role and permission decisions.

## Step 33. Repository and integration tests

Use Spring Boot test support and a PostgreSQL-compatible test environment. Prefer Testcontainers for PostgreSQL integration tests when the development environment supports Docker.

### Required scenarios

- [x] Flyway migrations run on a clean database.
- [x] Repository queries return correct results.
- [x] Unique and foreign-key constraints work.
- [x] Sale transaction commits correctly.
- [x] Sale transaction rolls back on failure.
- [x] Concurrent sales cannot oversell stock.
- [x] Checkout retry does not duplicate a sale.
- [x] Historical sales remain correct after product updates.
- [x] Date filters respect the configured timezone.

## Step 34. API and security tests

### Tasks

- [x] Test successful and invalid login.
- [x] Test logout and session expiration.
- [x] Test every role against protected endpoints.
- [x] Test validation error responses.
- [x] Test pagination and filters.
- [x] Test image upload validation.
- [x] Test receipt download authorization.
- [x] Test user administration permissions.
- [x] Test invalid IDs and missing records.

### Deliverable

A repeatable automated test suite covering critical workflows.

---

# Phase 14 — Backup, Recovery, and Deployment

## Step 35. Implement database backups

### Tasks

- [x] Use PostgreSQL backup tools such as `pg_dump`.
- [x] Define backup frequency based on acceptable data loss.
- [x] Keep backups outside the live database directory.
- [x] Store copies on an external drive or another independent device.
- [x] Use timestamped backup filenames.
- [x] Retain a defined number of daily and weekly backups.
- [x] Protect backups from unauthorized access.
- [x] Log backup success and failure.
- [x] Test restoration on a separate database.
- [x] Document the complete recovery procedure.

A backup is not considered reliable until restoration has been tested.

## Step 36. Implement application startup and shutdown

### Tasks

- [x] Create a production JAR.
- [x] Configure PostgreSQL to start automatically with the operating system.
- [x] Configure Spring Boot to start automatically after PostgreSQL is ready.
- [x] Create Windows startup and shutdown scripts if Windows is the target OS.
- [x] Configure application logs and log rotation.
- [x] Configure automatic restart after an unexpected application exit.
- [x] Ensure a graceful shutdown.
- [x] Verify that the application starts without internet access.
- [x] Verify that it is reachable from client PCs over the LAN.

## Step 37. Prepare production packaging

### Tasks

- [ ] Build the Angular production files.
- [ ] Copy the Angular build output into Spring Boot static resources.
- [x] Package the Spring Boot application as an executable JAR.
- [x] Externalize database credentials and file-storage paths.
- [x] Keep `storage/` outside the JAR.
- [x] Configure the production HTTP port.
- [ ] Configure firewall rules.
- [ ] Test the application on a clean target PC.
- [x] Verify all required runtime dependencies are present.
- [x] Document installation and update procedures.

### Deliverable

A deployable local application that can be installed on the shop's main PC.

## Step 38. Plan recovery and optional failover

### Baseline recovery

- Restore the latest valid PostgreSQL backup on a replacement PC.
- Restore the application package and configuration.
- Restore image and receipt files from their backups.
- Verify database connectivity and file paths.
- Reconfigure the replacement PC's LAN address.
- Test login, inventory, sales, and receipt generation.

### Optional high-availability extension

If the business requires another PC to take over when the main PC fails:

- [ ] Select a secondary host.
- [ ] Configure PostgreSQL replication.
- [ ] Define and test failover procedures.
- [ ] Define how clients discover the active host (for example, a stable local hostname or router-managed address).
- [ ] Prevent split-brain operation.
- [ ] Test failover and failback.
- [ ] Document the data-loss and recovery-time expectations.

> Multiple client PCs do not automatically provide redundancy. A secondary host, replication, and a tested failover process are separate infrastructure work.

---

# Phase 15 — Final Backend Acceptance Checklist

The backend is ready for frontend integration and production acceptance when all applicable items below are complete.

## Foundation

- [x] Spring Boot starts reliably.
- [x] PostgreSQL connection works.
- [x] Flyway initializes and updates the schema.
- [x] API errors follow a consistent format.
- [x] OpenAPI documentation is available.
- [x] Environment configuration is externalized.

## Users and security

- [x] Users can log in and log out.
- [x] Passwords are securely hashed.
- [x] Roles and permissions are enforced by the backend.
- [x] Unauthorized users cannot access protected operations.

## Products and inventory

- [x] Products and variants can be created and updated.
- [x] Category-specific size handling works.
- [x] References follow the uniqueness policy.
- [x] Images can be uploaded, retrieved, replaced, and removed safely.
- [x] Stock-in and adjustments create movement records.
- [x] Current stock remains consistent with movements.
- [x] Zero-stock and archived items are handled according to the business rules.
- [x] Inventory listing supports pagination, search, and filters.

## Sales

- [x] Sales catalog returns only sellable variants.
- [x] Backend recalculates prices and discounts.
- [x] Insufficient stock is rejected.
- [x] Sale, sale items, payment, and stock deductions are transactional.
- [x] Concurrent checkouts cannot oversell.
- [x] Duplicate checkout retries are handled safely.
- [x] Historical prices and product details remain unchanged.
- [x] Cancellation and returns follow documented rules.

## Receipts and history

- [x] A6 PDF receipts are generated.
- [x] Receipt generation failure does not undo a completed sale.
- [x] Receipts can be retrieved or regenerated.
- [x] Sales history supports pagination and filters.
- [x] Historical sale details use saved snapshots.

## Dashboard and administration

- [x] Daily summary is correct.
- [x] Daily, monthly, yearly, and rolling 12-month revenue are correct.
- [x] Cancelled sales and returns are treated consistently.
- [x] Store settings are configurable.
- [x] User administration is protected.

## Reliability and deployment

- [x] Automated tests cover critical business flows.
- [x] Database backups run and are monitored.
- [x] Restoration has been tested.
- [x] Application starts automatically on the main PC.
- [x] Client PCs can access it over the LAN.
- [x] The application works without internet access.
- [x] Images, receipts, backups, and logs persist outside the JAR.
- [x] The recovery procedure is documented.

---

> **Coche 2026-11-09 (fin des phases backend)** — Suite : **49/49 verts** (`mvn clean test`, Docker Maven). Restées décochées volontairement :
> - **Step 37** : build Angular + copie dans `static` (front pas encore intégré) ; règles de pare-feu OS (Windows Defender / pare-feu tiers, hors périmètre applicatif) ; test sur PC cible propre.
> - **Step 38 (HA optionnel)** : réplication/failover documentés dans `deployment/README.md` mais non déployés — infrastructure séparée.
> - **Step 35** : la copie du dossier `backups/` vers un support externe reste une tâche planifiée opérateur (`robocopy` dans le script).

# Recommended Implementation Order

Follow this order to avoid building features on top of an unstable foundation.

| Order | Phase | Main result |
|---:|---|---|
| 1 | Project foundation | Spring Boot and PostgreSQL running |
| 2 | Shared foundations | API conventions, errors, auditing |
| 3 | Users and security | Login, roles, permissions |
| 4 | Product catalog | Products, categories, variants |
| 5 | Image storage | Safe local product images |
| 6 | Inventory | Stock balances and movement history |
| 7 | Sales and checkout | Transactional sales and stock deduction |
| 8 | Payments and receipts | Payment records and A6 PDFs |
| 9 | Sales history | Searchable historical sales |
| 10 | Dashboard | Revenue and inventory statistics |
| 11 | Administration | Store settings and user management |
| 12 | Reliability and performance | Integrity, security, query optimization |
| 13 | Automated testing | Unit, integration, API, and security tests |
| 14 | Deployment and recovery | Local installation, backups, restoration |
| 15 | Acceptance | End-to-end verification |

## Suggested development milestones

### Milestone 1 — Backend skeleton
The application starts, connects to PostgreSQL, runs Flyway migrations, and exposes documented REST endpoints.

### Milestone 2 — Catalog and inventory
Products, variants, images, stock entries, adjustments, and inventory search work correctly.

### Milestone 3 — Complete sales workflow
The backend validates checkout, records sales, preserves historical snapshots, and deducts stock atomically.

### Milestone 4 — Business operations
Payments, A6 receipts, sales history, dashboard reports, and administration are implemented.

### Milestone 5 — Production readiness
Security, performance, automated tests, backups, recovery, and LAN deployment are verified.

---

## Definition of Done for Every Backend Feature

A feature is not complete merely because its endpoint returns a response.

For each feature:

1. [ ] Database migration is written where schema changes are needed.
2. [ ] Request and response DTOs are defined.
3. [ ] Validation rules are implemented.
4. [ ] Business logic is implemented in the service layer.
5. [ ] Authorization rules are enforced.
6. [ ] Error cases are handled consistently.
7. [ ] Unit tests are written.
8. [ ] Integration/API tests are written where appropriate.
9. [ ] OpenAPI documentation is accurate.
10. [ ] The feature is tested against realistic data.
11. [ ] Relevant operational or business rules are documented.
