# Frontend Planning — Clothes Management Application

> **Goal:** Build the complete Angular single-page application that consumes the delivered Spring Boot backend (see `backend-planning.md`, Phases 1–12), covering authentication, inventory, product catalog, POS sales with receipts, sales history, dashboard, and administration.
>
> **Frontend stack:** Angular (latest stable, ≥ 21: standalone components, signals, `@if`/`@for` control flow, Vitest test runner), TypeScript, Angular CLI + esbuild, Tailwind CSS, Angular Material, Angular HttpClient with RxJS, Angular Reactive Forms, Apache ECharts (`echarts` + `ngx-echarts`), Playwright (end-to-end tests only).
>
> **Deployment model (unchanged):** One main PC serves both the API and the Angular static files through Embedded Tomcat at `http://<LAN-IP>:8080`. In production every request is same-origin. During development, the Angular dev server (`localhost:4200`) proxies to the API (`localhost:8080`).
>
> **Design system (decided 2026-11-06):** **linear.app** — persisted at the project root as `DESIGN.md`. Dark canvas `#010102`, surface ladder, lavender accent `#5e6ad2` used sparingly (primary action, focus, brand), hairline borders, Inter as the open substitute for the proprietary Linear fonts (self-hosted — the app must work without internet), JetBrains Mono for references/IDs.

---

## 0. Project Rules and Implementation Strategy

### 0.1 Architecture

Angular SPA, lazy-loaded feature areas, signal-based local state. No state library (NgRx is not justified at this scope).

```text
frontend/
├── angular.json, package.json, tsconfig.json, proxy.conf.json
└── src/
    ├── main.ts, styles.css (token map + Tailwind), index.html
    ├── environments/
    ├── app/
    │   ├── app.config.ts, app.routes.ts
    │   ├── core/
    │   │   ├── models/            ← one file per backend DTO group, typed to match the API exactly
    │   │   ├── services/          ← one API service per backend controller + shared stores
    │   │   ├── guards/            ← auth.guard, role.guard
    │   │   ├── interceptors/      ← auth interceptor, api-error interceptor
    │   │   └── bootstrap/         ← app initializer (CSRF + session restore)
    │   ├── shared/
    │   │   ├── components/        ← status-badge, page-input, empty-state, currency/date pipes, confirm dialog
    │   │   └── directives/
    │   ├── features/
    │   │   ├── login/
    │   │   ├── dashboard/         ← ADMIN, MANAGER only
    │   │   ├── pos/               ← selling screen (catalog + cart + checkout)
    │   │   ├── history/           ← sales history + sale detail + receipt
    │   │   ├── inventory/         ← stock list, stock-in, adjustments, movements
    │   │   ├── products/          ← products, variants, images, catalog data admin
    │   │   ├── users/             ← ADMIN only
    │   │   ├── settings/          ← ADMIN only
    │   │   └── audit/             ← ADMIN only
    │   └── layouts/
    │       └── main-layout/       ← top bar (56px) + sidebar, role-filtered nav
    └── assets/fonts/              ← self-hosted Inter + JetBrains Mono (no CDN)
```

### 0.2 General coding rules

- One Angular service per backend controller, named `XxxApi` (e.g. `ProductsApi`, `InventoryApi`, `SalesApi`). Components never call `HttpClient` directly.
- Models in `core/models/` mirror the backend DTOs field-for-field (see §1 contract). A model with a wrong field name is a bug, not a style choice.
- All money values displayed come from backend-calculated fields (`subtotal`, `total`, `lineTotal`, …). The only client-side arithmetic allowed is the provisional cart display, clearly labeled and always re-validated by the backend checkout.
- All lists are server-paginated. The backend envelope `PageResponse<T>` (`items/page/size/totalElements/totalPages`) is the only list contract; no client-side stitching of pages.
- Form validation mirrors backend constraints exactly (max lengths, positive quantities, password 10–72, discount/price-override rules). Never invent stricter or looser rules silently.
- Errors are handled centrally: the error interceptor maps `ApiErrorResponse` to toasts / inline field errors / session-expiry handling. Components stay free of try/catch boilerplate except for UX-specific flows (checkout, file upload).
- Timezone: datetimes arrive as ISO instants. Display them in the **store timezone** received from `GET /api/v1/config` (`timeZone` field, fallback browser tz), never blindly in the browser's local zone.
- Currency: display currency and symbol come from `GET /api/v1/config` (`currency` field), used in a shared `money` pipe.
- Design system: tokens only, defined once in `styles.css` as CSS custom properties and mapped to Tailwind + Angular Material. No hex value in any component file. rule of thumb from `DESIGN.md`: lavender for primary action/focus only, surface ladder for hierarchy, hairline borders, 8px button radius (never pill CTAs).
- Accessibility: WCAG AA contrast on the dark canvas, focus-visible rings in `primary-focus`, ≥ 44px touch targets on POS controls (cashiers work fast), `prefers-reduced-motion` respected.
- UI copy language: **French** for user-facing labels (shop staff), kept in a single `i18n.ts` dictionary so it can change in one place. *(Decision to confirm at Phase 3 review.)*

### 0.3 Backend integration contract (extracted, authoritative)

- Base URL `/api/v1`, JSON, cookie session `JSESSIONID` (30-minute timeout), CSRF cookie `XSRF-TOKEN` → header `X-XSRF-TOKEN` (Angular's built-in defaults match both names — configure `withXsrfConfiguration` explicitly anyway).
- Every response may omit `null` fields (`non_null` Jackson inclusion): all model fields optional-or-primitive, render defensively.
- Errors: `{ timestamp, httpStatus, errorCode, message, path, fieldErrors: [{field, message}] }`. Key codes: `UNAUTHENTICATED` (401), `ACCESS_DENIED` (403), `VALIDATION_FAILED` (400), `RESOURCE_NOT_FOUND` (404), `CONFLICT`/`BUSINESS_RULE_VIOLATION` (409), `STOCK_CHANGED_WHILE_CHECKOUT` (409, checkout race), duplicate reference `CONFLICT`, `IMAGE_TYPE_NOT_SUPPORTED` (415), `IMAGE_TOO_LARGE` (413), `RECEIPT_UNAVAILABLE` (503), `AUTH_FAILED` (login 401).
- Roles: `ADMIN`, `MANAGER`, `CASHIER`, `STOCK_MANAGER`; enforced server-side, mirrored only for nav/guards.
- The backend (today) serves **no** frontend page: Phase 12 adds SPA static hosting + a fallback controller on the backend side (coordinates with backend-planning Step 37).

---

## 1. Route and Permission Map (single source of truth for guards and nav)

| Route (under `MainLayout`) | Feature | Roles |
|---|---|---|
| `/login` (standalone, no layout) | login | anonymous |
| `/dashboard` | dashboard | ADMIN, MANAGER |
| `/pos` | selling | ADMIN, MANAGER, CASHIER |
| `/history`, `/history/:saleId` | sales history | all authenticated |
| `/inventory`, `/inventory/movements`, `/inventory/low-stock` | inventory | all authenticated |
| `/products`, `/products/:id`, `/products/:id/variants` | catalog + variants + images | ADMIN, MANAGER, STOCK_MANAGER |
| `/catalog-data` (categories/models/colors/sizes) | catalog data admin | ADMIN, MANAGER, STOCK_MANAGER |
| `/users` | user administration | ADMIN |
| `/settings` | store settings | ADMIN |
| `/audit-log` | audit log | ADMIN |
| `/profile` | own account (change password) | all authenticated |

Every mutating screen also hides its actions per role (e.g. CASHIER sees read-only inventory, no stock-in form; checkout-only roles are enforced again by the API anyway).

---

# Phase 1 — Angular Project Foundation

## Step 1. Scaffold the workspace

### Tasks

- [ ] Create the `frontend/` workspace (`ng new`, no SSR, standalone, CSS).
- [ ] Pin Angular latest stable; verify esbuild builder; add `npm` scripts (`start`, `build:prod`, `test`, `e2e`).
- [ ] Install and configure Tailwind CSS (v4).
- [ ] Install Angular Material (a small set: dialogs, snackbar, select, datepicker not needed) and `echarts` + `ngx-echarts`.
- [ ] Add `proxy.conf.json` (`/api` → `http://localhost:8080`, `changeOrigin`).
- [ ] Create `environment.ts` / `environment.prod.ts`: `apiBaseUrl = '/api/v1'` in both (same-origin in prod, proxied in dev — no double CORS surface).
- [ ] Self-host fonts: download Inter + JetBrains Mono woff2 into `assets/fonts/` (offline requirement), declare `@font-face` in `styles.css`.
- [ ] Verify `ng serve` boots and the proxy reaches the running backend (`GET /api/v1/auth/csrf` returns cookies).

### Deliverable

A dev environment where Angular calls the real backend end-to-end at first scratch.

## Step 2. Design system token map

### Tasks

- [ ] Write `styles.css`: CSS custom properties for the full palette (canvas `#010102`, surface-1/2/3/4, hairline tiers, ink tiers, primary `#5e6ad2` / hover `#828fff` / focus `#5e69d1`, success `#27a644`), radius scale (4/6/8/12/16/pill), spacing scale (4..48px), typography scale (body 14/16, button 14/500, caption 12, display 28/22 with negative tracking).
- [ ] Map tokens into Tailwind theme + Angular Material dark theme (primary = lavender, accent = lavender, warn = red used only for destructive confirmations — the one sanctioned extension documented in `DESIGN.md` gaps).
- [ ] Build the shared primitives: button (primary/secondary/tertiary/inverse + hover/pressed/focus/disabled), text input + focus ring (2px `primary-focus` at 50% opacity), status-badge pill, card (surface-1 + hairline, 12px).
- [ ] Lint rule/pass: zero raw hex values outside `styles.css` and Material theme file.

### Deliverable

The linear.app look implemented once, reusable by all features.

---

# Phase 2 — Core Infrastructure (auth, errors, API conventions)

## Step 3. Models and API envelope

### Tasks

- [ ] `core/models/api.ts`: `PageResponse<T>` (`items`, `page`, `size`, `totalElements`, `totalPages`), `ApiError` (`timestamp`, `httpStatus`, `errorCode`, `message`, `path`, `fieldErrors`), sort-param helper (`field,direction`).
- [ ] `core/models/auth.ts`: `CurrentUser` (`id`, `username`, `displayName`, `role`), `UserView` (full admin variant: + `email`, `enabled`, `createdAt/updatedAt`), `LoginRequest`, `PasswordChangeRequest`.
- [ ] `core/models/catalog.ts`: `ProductSummaryView`, `ProductView`, `VariantView`, `CategoryView` (`sizeSystem: NONE|CLOTHING|SHOE`, `allowsColor`), `ModelView`, `ColorView`, `SizeView` + create/update request types.
- [ ] `core/models/inventory.ts`: `InventoryItemView`, `MovementView`, `MovementType` (6 values), `MovementDirection`, request types (`StockInRequest`, `AdjustmentRequest`).
- [ ] `core/models/sales.ts`: `CheckoutItemRequest`, `CheckoutRequest` (`idempotencyKey` ≤ 64 chars, `paymentMethod CASH|CARD`, `cashReceived`), `SaleView`, `SaleItemView`, `PaymentView`, `SaleSummaryView`, `PaymentMethod`, `SaleStatus`.
- [ ] `core/models/dashboard.ts`: `TodaySummary`, `DailyPoint`, `MonthlyPoint`, `TopProduct`; `core/models/settings.ts` (`SettingsView`, `SettingsUpdateRequest`, `ConfigView`); `core/models/audit.ts` (`AuditLogView`).

### Deliverable

A typed mirror of the API — every screen compiles against real shapes.

## Step 4. HTTP pipeline

### Tasks

- [ ] `provideHttpClient` with `withXsrfConfiguration({ cookieName: 'XSRF-TOKEN', headerName: 'X-XSRF-TOKEN' })`.
- [ ] Base-API helper: all requests `withCredentials: true`, typed, with optional query-object → `HttpParams` mapping (skip null/undefined).
- [ ] One API service per controller (`AuthApi`, `ProductsApi`, `VariantsApi`, `CatalogDataApi`, `InventoryApi`, `SalesApi`, `DashboardApi`, `SettingsApi`, `UsersApi`, `AuditLogApi`) with one method per backend endpoint, exact verbs/paths from backend-planning.
- [ ] Error interceptor: parse `ApiError`; 401 `UNAUTHENTICATED` → clear session, redirect `/login?returnUrl=…`; 403 → toast; anything else → normalized error object for toasts and inline `fieldErrors` binding.
- [ ] Global toast/snackbar service (dark themed, auto-dismiss, role-safe messages — never raw stack traces).

### Deliverable

Every future screen gets authenticated, CSRF-safe, well-errored HTTP for free.

## Step 5. Session bootstrap and guards

### Tasks

- [ ] App initializer: `GET /auth/csrf` (cookie refresh) → `GET /auth/me`; populate `AuthStore` (signal-based) or set `null`.
- [ ] `authGuard` (redirect to `/login` with `returnUrl`), `roleGuard` reading `data.roles` from route config (redirect to dashboard + "access denied" toast).
- [ ] `ConfigStore`: load `GET /api/v1/config` once (storeName, currency, timeZone, receiptFooter); reactive `money` and `storeDate` pipes built on it.
- [ ] Login screen (Phase 4) plugs into this same flow.

### Deliverable

A running app that restores sessions after refresh and denies unauthorized deep links.

---

# Phase 3 — App Shell and Navigation

## Step 6. Main layout

### Tasks

- [ ] `MainLayout`: sticky top bar 56px (canvas bg, store name from `ConfigStore`, user menu: display name, role badge, change password, logout), left sidebar with role-filtered nav from the §1 map, content router-outlet on canvas.
- [ ] Active-route state (surface-1 + ink text on active item per pricing-tab pattern), keyboard navigation, focus-visible rings.
- [ ] Route tree wired: lazy `loadComponent`/`loadChildren` per feature, titles, `roleGuard` data per route.
- [ ] Empty `/` redirect: role-aware landing (CASHIER → `/pos`, ADMIN/MANAGER → `/dashboard`, STOCK_MANAGER → `/inventory`).
- [ ] App-shell unit test (Vitest) for role-filtered nav + landing redirect.

### Deliverable

The frame every feature plugs into.

---

# Phase 4 — Login and Account

## Step 7. Login screen

### Tasks

- [ ] Standalone centered card (surface-1, lavender CTA) — one of the few allowed uses of the accent.
- [ ] Reactive form with backend-mirrored validation (both fields required); submit → `POST /auth/login`; on success navigate `returnUrl` or role landing.
- [ ] Error mapping: 401 `AUTH_FAILED` shows a single neutral message (backend already emits a unified message).
- [ ] Logout button (in user menu) → `POST /auth/logout` → login screen.
- [ ] Change own password (`/profile`, `PUT /users/me/password`, `currentPassword` + `newPassword` 10–72): success toast, inline field errors.

### Deliverable

Staff can sign in/out and rotate their own password.

---

# Phase 5 — Product Catalog and Variants (STOCK MANAGEMENT PART 1)

## Step 8. Products list and detail

### Tasks

- [ ] `GET /products` page: paginated table (name, category, model, variantCount, totalStock, min–max price, active badge), search input, category + model + isActive filters, server sort, pagination control.
- [ ] Product detail: header (image, name, category/model, status toggle `PATCH /status`), variant table listing `GET /products/{id}/variants`, "create variant" row.
- [ ] Product create/edit dialog: `categoryId` + `modelId` selects (only models of the selected category), name 1–160, description ≤ 500; validation errors inline. Edit sends only `PUT`-supported fields (`name`, `description`) — category/model immutable, UI reflects it.
- [ ] Archive/restore action via `PATCH /products/{id}/status` with confirm dialog (soft delete semantics — never a "delete" button).
- [ ] Unit tests: filter param building, immutability of category/model on edit.

### Deliverable

A complete product catalog management screen.

## Step 9. Variants and references

### Tasks

- [ ] Variant create dialog: color select (only when `category.allowsColor`), size select filtered by `GET /catalog/sizes?system={sizeSystem}` (`SHOE` vs `CLOTHING`, `NONE` → hidden), reference (uniqueness errors `COLOR_ALREADY_USED`-style codes shown inline), price ≥ 0.
- [ ] Variant edit dialog: partial-update semantics (`PUT /variants/{id}`), archive via `isActive: false`.
- [ ] Global variant search page `GET /variants` (productId/category/color/size filters) for support lookups.

### Deliverable

Sellable variants with category-aware color/size rules.

## Step 10. Product images

### Tasks

- [ ] Upload control (product detail): `POST /products/{id}/image` multipart `file`; client-side pre-checks (jpg/png/webp, ≤ 5 MB), progress state; error codes 413/415 mapped to friendly messages.
- [ ] Preview: the `<img>` may point at `GET /products/{id}/image` directly (cookie-authenticated); fallback placeholder on 404.
- [ ] Replace (upload again) and remove (`DELETE`, idempotent) with confirm dialog; removal notes state no binary ever leaves `storage/images/stock/`.

### Deliverable

Safe image lifecycle fully driven from the product screen.

## Step 11. Catalog data administration (categories, models, colors, sizes)

### Tasks

- [ ] Tabs screen backed by `GET /catalog/categories|models|colors|sizes`.
- [ ] Create dialogs for all four (models require `categoryId`; sizes require `system`);
- [ ] Status toggles for categories and models (`PATCH …/status`). Duplicate codes (`CATEGORY_CODE_ALREADY_USED`, etc.) shown inline.
- [ ] Guard: the whole route is STOCK_MANAGER-warning — CASHIER never sees it.

### Deliverable

Reference data administers itself without code changes (mirrors backend settings philosophy).

---

# Phase 6 — Inventory and Stock Movements (STOCK MANAGEMENT PART 2)

## Step 12. Inventory screen

### Tasks

- [ ] `GET /inventory`: paginated grid of variants (image thumbnail by productId, product, reference (mono font), category/model, color, size, stock, price), search + filters (category, model, color, size, stockStatus, includeArchived), server pagination.
- [ ] `GET /inventory/low-stock` view with threshold from settings; badge styling with `semantic-success`/warn treatment per `DESIGN.md` gaps note.
- [ ] Row actions: view movement history (dialog fed by `GET /inventory/variants/{id}/movements`), stock-in, adjustment — visibility per role (mutating actions hidden for CASHIER).

### Deliverable

The daily stock screen the shop lives in.

## Step 13. Stock-in and adjustments

### Tasks

- [ ] Stock-in dialog: variant selector (search by product/reference), quantity 1–100000, movement type limited to `INITIAL_ENTRY`/`PURCHASE_ENTRY`, optional source/note ≤ 500.
- [ ] Adjustment dialog: `MANUAL_INCREASE`/`MANUAL_DECREASE` only, quantity 1–100000, **reason required** (backend enforced, UI mirrors), confirm summary before submit.
- [ ] Success → toast + refreshed row quantity; insufficient-stock (409) shown inline.
- [ ] Unit tests: dialog validation mirrors backend constraints exactly.

### Deliverable

Auditable stock operations—one movement row each, zero silent count edits.

## Step 14. Global movement journal

### Tasks

- [ ] `GET /inventory/movements` page: filters (variant, type, direction, sale, date range as ISO instants), paginated timeline (type badge, IN/OUT direction, quantity, resultingQuantity, reason, createdBy, timestamp in store tz).
- [ ] Read-only by design: no edit/delete affordance anywhere (journal is immutable backend-side).

### Deliverable

A complete, trusted audit surface for stock.

---

# Phase 7 — POS Selling and Checkout

The flagship screen (`cdc.md` §3): left catalog ~7/9, right cart ~2/9.

## Step 15. Sales catalog

### Tasks

- [ ] `GET /sales/catalog` panel: responsive card grid (image, product name, reference, color, price, available quantity chip), search box + category/model/color/size filters, infinite/paged mode with server pagination.
- [ ] Only active, in-stock variants (backend already filters); zero-stock items never render here.
- [ ] Stock shown is "as of load": after each checkout the affected cards refresh.

### Deliverable

The fast browse/select surface for cashiers.

## Step 16. Product sale dialog and cart

### Tasks

- [ ] Click a card → modal: color/size are fixed per variant (the card row is already a single variant); quantity stepper (1–999), price input **pre-filled with the variant price**, editable only if the current role may override (CASHIER: no; ADMIN/MANAGER: yes, must stay ≤ catalog price — backend enforces); "add to cart".
- [ ] Cart panel (right column): lines (name, color, size, qty, price, line total provisional), remove-line, clear; provisional total labeled "à titre indicatif — recalculé par le serveur".
- [ ] Cart state in a signal store persisted to `sessionStorage` so a refresh/expiry mid-shift doesn't lose it (Review Focus #1).
- [ ] Client-side guard against overselling local knowledge: cap quantity at displayed stock, but never block the server's final word.

### Deliverable

A fluid cart matching the cdc journey, backend-authoritative mindset.

## Step 17. Payment and checkout

### Tasks

- [ ] "Encaisser" dialog: payment method `CASH`/`CARD`; CASH requires `cashReceived` field with large keypad-style input, computes change due (pure display); optional `paymentReference`.
- [ ] Submit builds `CheckoutRequest` with `idempotencyKey = crypto.randomUUID()` generated **once per checkout attempt**; exact same key reused on automatic retry/replay so the backend's idempotency answers 200 not a second sale.
- [ ] On 201 (or replay 200): success view (sale number, total, payments) + actions: **print/download receipt** `GET /sales/{id}/receipt` (open in hidden iframe → print), "new sale" resets cart & catalog.
- [ ] On 409 `STOCK_CHANGED_WHILE_CHECKOUT`: message "stock modifié pendant la vente", reload the cart lines' current stock from `/sales/catalog`, highlight offending lines, keep the cart (Review Focus #3); no silent retry loops.
- [ ] Cancel line / abandon cart with no API call (cart is client-only).

### Deliverable

A race-safe, idempotency-safe checkout that prints A6 receipts.

---

# Phase 8 — Sales History

## Step 18. History list and detail

### Tasks

- [ ] `GET /sales`: paginated table (saleNumber mono, date/time store-tz, cashier, payment method, status badge COMPLETED/CANCELLED, discount, total), filters (saleNumberLike, dateFrom/dateTo via datetime-local → ISO, cashierId, paymentMethod, status, minTotal/maxTotal), server sort.
- [ ] Detail view `GET /sales/{id}` (items via `GET /sales/{id}/items` snapshot fields — product, ref, color, size, qty, unit price, discount, final line totals; payments section with change due; cancellation info: cancelledBy/At, reason).
- [ ] Receipt button (`GET /{id}/receipt`, `Content-Disposition: attachment`) with 503 `RECEIPT_UNAVAILABLE` → retry affordance (backend regenerates lazily).
- [ ] Cancel sale action: ADMIN/MANAGER only, reason required (≤ 500), confirm dialog listing stock-restock consequences; 409 on re-cancel surfaced.

### Deliverable

Searchable, auditable history with receipts and cancellation workflow.

---

# Phase 9 — Dashboard (ADMIN, MANAGER)

## Step 19. Summary and charts

### Tasks

- [ ] Today summary cards from `GET /dashboard/summary` (revenue, completed/cancelled counts, discounts, average ticket) + `timeZone` label.
- [ ] Charts (ngx-echarts, dark-theme config from tokens): revenue by day `daily?days=14|30`, by month `monthly?months=12`, rolling 12 months `last-12-months`; top products `top-products?limit=5/10` (horizontal bars); low-stock table from `dashboard/low-stock`.
- [ ] Period selectors wired to query params; empty periods render zero-lines, not blank charts (backend tested for empty data).
- [ ] Metric captions state exactly what each number means (e.g. "CA encaissé — ventes annulées exclues") to avoid the naming ambiguity the backend planning warned about.

### Deliverable

Charted daily/monthly/yearly revenue ready for the shop's big screen.

---

# Phase 10 — Administration (ADMIN)

## Step 20. Users administration

### Tasks

- [ ] `GET /users` table (username, displayName, email, role badge, enabled, createdAt), create dialog (`POST`, password 10–72 with strength hint), edit (`PUT` partial), enable/disable (`PATCH /users/{id}/status` semantics via `PUT enabled`), reset password (`PATCH /users/{id}/password`).
- [ ] Client-side mirrors of backend protections (disable-yourself/last-admin errors surface from API codes), never duplicate them as fake rules.

### Deliverable

Controlled user management matching the backend's rules.

## Step 21. Store settings and audit log

### Tasks

- [ ] Settings form `GET`/`PUT /settings` (storeName, address, phone, email, currency ISO [A-Z]{3}, timeZone, receiptFooter, lowStockThreshold, maxDiscountPercent 0–100);_timezone picker offers common zones + `STORE_TIMEZONE` sentinel.
- [ ] Audit log page `GET /audit-log`: newest-first table (actor, action, entityType, entityId, details, date store-tz) with pagination (backend caps size at 200).

### Deliverable

Configuration and traceability without touching code.

---

# Phase 11 — Polish, Accessibility, Responsive QA

## Step 22. QA loop (`design-md` process)

### Tasks

- [ ] Playwright/DevTools screenshots at 1440 / 1280 / 1024 / 768 widths: dashboard, POS, inventory, history, detail dialogs; POS is desktop-first per deployment (LAN PCs), other screens collapse gracefully.
- [ ] Checklists: no non-palette hex in built CSS; focus-visible on every interactive; ≥ 44px targets on POS controls; status badges pill 2/8; money/date formatting everywhere via shared pipes; `prefers-reduced-motion`; no horizontal overflow.
- [ ] Keyboard-only pass: POS flow fully operable (search → open card → qty → add → checkout) without mouse.
- [ ] Error-state pass: simulate 401 (expired session), 403, 404, 409, 413/415, 503 — each lands on its designed UX.

### Deliverable

A polished, accessible LAN app that looks deliberately designed, not generic.

---

# Phase 12 — Automated Testing

## Step 23. Unit tests (Vitest, per feature)

### Tasks

- [ ] Auth: guard matrix (anonymous/genuine/each role × each route), session restore on refresh, 401 interceptor flow.
- [ ] Error pipeline: every `errorCode` maps to designed UX; `fieldErrors` bind to controls.
- [ ] Cart: provisional totals, quantity caps, idempotency-key stability across retries with the same cart attempt, cart persistence across refresh.
- [ ] Forms: validation parity with backend constraints for products, variants, stock, checkout, users, settings.
- [ ] Pipes: `money` (currency from config), `storeDate` (store tz), status badges.

## Step 24. Component integration tests

### Tasks

- [ ] POS happy path with `HttpClientTestingBackend`-style mocks: catalog → card dialog → add 2 lines → CASH with change → 201 → receipt link.
- [ ] Checkout 409 branch restores cart and refreshes stock.
- [ ] History filters build correct query params (datetime → ISO instant).
- [ ] Dashboard renders zero-data series without exceptions.

## Step 25. End-to-end tests (Playwright, against full stack)

### Tasks

- [ ] E2E #1: login ADMIN → create product + variant + image → stock-in → POS sell 1 → receipt downloadable → line appears in history & dashboard.
- [ ] E2E #2: insufficient stock flow → 409 UX; cancellation restocks and re-announces.
- [ ] Runs against a disposable test database (reuse backend Testcontainers posture or a dedicated local schema); seeded admin via documented bootstrap.

### Deliverable

A repeatable test suite proving the frontend against the real API.

---

# Phase 13 — Production Build and Packaging

## Step 26. Serve the SPA from Spring Boot

### Tasks

- [ ] `ng build --configuration production` → budgets checked (initial bundle lazy-per-feature; `_nghm`/`brotli`-friendly config kept default).
- [ ] Copy `frontend/dist/**/browser/*` into `backend/src/main/resources/static/` (script `deploy-frontend.mjs` + npm run task; documented in backend Step 37).
- [ ] **Backend companion task (add to backend-planning Step 37):** add a single MVC controller forwarding non-`/api`, non-asset GET routes to `index.html` so Angular deep links (`/history/…`) survive refresh; ensure static-asset caching headers for hashed files and `no-cache` for `index.html`.
- [ ] Verify: `java -jar` → login from `http://localhost:8080/`, deep link refresh works, proxy-free same-origin cookies/CSRF, fonts/images load offline.
- [ ] `deployment/scripts/start.bat|stop.bat` remain the entry points (already backend-owned).

### Deliverable

One JAR, one port, full app — as the spec's architecture demands.

---

# Phase 14 — Frontend Acceptance Checklist

Foundation

- [ ] App boots offline (no CDN fonts/assets); dev proxy and prod same-origin both verified.
- [ ] Every list uses `PageResponse` pagination; no unbounded client loads.

Security/session parity

- [ ] 401 → clean re-login with `returnUrl`; CSRF survives refresh; role-only routes guarded and nav-filtered.
- [ ] Sessions timeout after 30 min: user gets the login screen, cart survives (Review Focus #1).

Catalog & inventory parity

- [ ] Category-aware size systems (`NONE|CLOTHING|SHOE`) route the right size lists; shoe sizes only on SHOE.
- [ ] Reference uniqueness errors surfaced; archive-not-delete everywhere; archived items excluded from active POS/inventory views.
- [ ] Images upload/replace/remove with 413/415 handling and 404 placeholders.

Sales

- [ ] POS shows only sellable variants; totals always come from the server at checkout.
- [ ] Idempotency key per attempt; replay returns the same sale, never a duplicate.
- [ ] 409 `STOCK_CHANGED_WHILE_CHECKOUT` UX keeps the cart, refreshes stock, explains.
- [ ] Receipt retrievable/regenerable; 503 offers retry and never blocks a committed sale's display.

History & dashboard

- [ ] Filters map 1:1 to backend params; datetimes sent as ISO instants; displayed in store tz.
- [ ] Cancelled sales treated in UI as excluded from revenue charts, labelled accordingly.

Administration

- [ ] Settings validation mirrors backend (currency regex, discount 0–100); audit-log read-only.

Quality

- [ ] Vitest suite green; Playwright e2e green against full stack; QA screenshot loop documented (three rounds max per `design-md`).
- [ ] Zero stray hex values; `DESIGN.md` honored (dark canvas, single accent, hairline cards).

---

## Recommended Implementation Order

| Order | Phase | Main result |
|---:|---|---|
| 1 | Foundation (P1) | Angular workspace calling the real API |
| 2 | Design tokens (P1.2) | linear.app look, one token map |
| 3 | Core infra (P2) | Auth, CSRF, guards, errors |
| 4 | Shell + login (P3–P4) | Users can sign in and navigate |
| 5 | Catalog (P5) | Products, variants, images, reference data |
| 6 | Inventory (P6) | Stock-in, adjustments, movements |
| 7 | POS (P7) | The flagship selling flow |
| 8 | History (P8) | Searchable auditable sales |
| 9 | Dashboard (P9) | Revenue statistics |
| 10 | Administration (P10) | Users, settings, audit |
| 11 | QA (P11) | Design + a11y hardening |
| 12 | Tests (P12) | Unit + e2e suites |
| 13 | Packaging (P13) | SPA inside the Spring Boot JAR |

Parallelization notes: P5 and P6 can be built by two tracks after P3–P4; P7 depends on P5 (catalog) but not P6; P9–P10 are independent of each other.

---

## Review Focus (spec-implied failure modes no single task's test fully covers)

1. **Session expiry mid-shift** (30-min timeout): checkout click at minute 31 must not lose the cart — persisted to `sessionStorage`, restored after re-login. → pinned by Phase 12 cart persistence test.
2. **Expired/missing CSRF cookie** after suspension: login POST receives 403 otherwise; app initializer always refreshes the token before auth attempts. → pinned by Phase 12 auth test asserting csrf pre-flight.
3. **Stock race** (two cashiers, one last item): loser gets `STOCK_CHANGED_WHILE_CHECKOUT` — cart survives, stock refreshed, offending lines highlighted, no auto-resent duplicate. → pinned by E2E #2-style POS 409 test.
4. **Timezone correctness**: a sale stored at 23:59 UTC store-day boundary must render on the correct store-tz day in history and dashboard captions; store tz comes from `/config`, not the browser. → pinned by `storeDate` pipe test with a fixed non-local tz.
5. **Money as floats**: any client-side recomputation of a server total (rounding drift) is forbidden; provisional cart math is labeled as indicative and never compared to backend authority silently. → pinned by cart unit test asserting server totals replace provisional ones after checkout.

---

## Definition of Done for Every Frontend Feature

1. [ ] One service method per endpoint consumed; models mirror backend DTO field names.
2. [ ] Validation mirrors backend constraints; server `fieldErrors` bind to the exact controls.
3. [ ] All error branches designed (401/403/404/409/5xx), even if the UX is a toast.
4. [ ] Role visibility: hidden actions per role map §1; backend remains the enforcer.
5. [ ] Loading/empty/error states for every list; pagination via `PageResponse` only.
6. [ ] Datetimes in store tz; money via shared pipe from config currency.
7. [ ] Tokens only (`DESIGN.md`); keyboard + focus-visible pass; touch targets on POS.
8. [ ] Unit tests for logic (guards, forms, pipes, cart math) and the feature's 409/error branches.
9. [ ] The feature is exercised against the real backend locally (proxy), not only mocks.
10. [ ] Copy consistent with the `i18n.ts` dictionary (French UI assumption, confirmed at Phase 3).

---

## Draft Decisions Awaiting Your Confirmation

1. **UI copy language: French** (staff-facing). Confirm at Phase 3.
2. **POS stays desktop-first** (LAN PCs with mouse/keyboard); responsive effort focuses on making other screens degrade gracefully. Confirm at Phase 3.
3. **Angular version**: latest stable at kickoff (≥ 21); pin the exact minor when scaffolding and record it in the README.
