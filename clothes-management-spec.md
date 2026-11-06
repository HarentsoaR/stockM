# Clothes Management Application

## 1. Project Overview

A locally hosted, multi-user clothes management web application for managing clothing inventory, sales, receipts, sales history, and business dashboards.

The application will run on one main PC connected to the local network. Other PCs will access it through a web browser using the main PC's local IP address. No internet connection or dedicated server is required for normal operation.

### Main features

- Clothing inventory and stock management.
- Product categories, models, colors, sizes, references, prices, and images.
- Stock movements and inventory history.
- Sales interface with product selection, filters, search, and shopping cart.
- Discounts and price overrides where authorized.
- Sales confirmation and automatic stock deduction.
- A6 PDF receipt generation and printing.
- Sales history and historical sale details.
- Dashboard with daily, monthly, and yearly revenue statistics.
- Multiple users accessing the same centralized application over the LAN.

---

## 2. Technology Stack

### Backend

| Technology | Purpose |
|---|---|
| Java 21 LTS | Backend programming language |
| Spring Boot 4.x | Backend framework |
| Spring Web MVC | REST API |
| Spring Data JPA + Hibernate | ORM and database access |
| Spring Security | Authentication and authorization |
| Jakarta Validation | Request and data validation |
| Flyway | Database schema migrations |
| Springdoc OpenAPI | REST API documentation |
| JUnit 5 + Mockito | Automated tests |
| Apache PDFBox | PDF receipt generation |
| Embedded Tomcat | HTTP server bundled with Spring Boot |
| Maven | Build and dependency management |

> Verify the compatibility of the selected Spring Boot, Java, and library versions before implementation. Use a supported Java LTS version compatible with the chosen Spring Boot release.

### Frontend

| Technology | Purpose |
|---|---|
| Angular | Frontend framework |
| TypeScript | Frontend programming language |
| Angular CLI + esbuild | Development tooling and production build |
| Tailwind CSS | Utility-first styling |
| Angular Material | UI components |
| Angular HttpClient | HTTP communication with the REST API |
| RxJS | Reactive programming and asynchronous streams |
| Angular Reactive Forms | Form management and validation |
| Apache ECharts | Dashboard charts and statistics |

### Database and file storage

| Technology | Purpose |
|---|---|
| PostgreSQL | Relational database |
| Local file storage | Product images, generated receipts, backups, and logs |

### Development and deployment

| Technology | Purpose |
|---|---|
| Git | Version control |
| Docker Compose | Optional local development environment and database setup |
| Windows scripts | Application startup, shutdown, and backup automation |

---

## 3. Architecture

Use a **Modular Monolith** architecture.

The backend is one Spring Boot application divided into business modules. The frontend is an Angular single-page application. PostgreSQL is the central database.

Microservices are not required for this application.

### Production architecture

```text
                         LOCAL NETWORK (LAN)
                                  |
              +-------------------+-------------------+
              |                   |                   |
           PC / POS             PC / Admin         PC / Stock
           Browser              Browser             Browser
              |                   |                   |
              +-------------------+-------------------+
                                  |
                           HTTP / Local IP
                                  |
                    +-------------------------+
                    |       MAIN PC           |
                    |                         |
                    |  Spring Boot            |
                    |  + Embedded Tomcat      |
                    |                         |
                    |  Angular static files   |
                    |  REST API               |
                    |                         |
                    |  PostgreSQL             |
                    |                         |
                    |  Local file storage     |
                    +-------------------------+
```

Example local URL:

```text
http://192.168.1.100:8080
```

All client PCs use the same backend and database. No separate Angular server or Node.js runtime is required in production.

### Development architecture

During development, Angular and Spring Boot can run separately:

```text
Angular development server: http://localhost:4200
Spring Boot API:            http://localhost:8080
PostgreSQL:                 localhost:5432
```

Configure an Angular development proxy or CORS appropriately for local development.

### Production frontend hosting

1. Build the Angular application.
2. Copy the generated static files into Spring Boot's static resources directory.
3. Package the backend as an executable JAR.
4. Run the JAR. Embedded Tomcat serves both the Angular application and REST API.

Example:

```bash
# From the frontend directory
ng build
```

Copy the generated browser output into:

```text
backend/src/main/resources/static/
```

Then package and run the backend:

```bash
# From the backend directory
mvn clean package
java -jar target/clothes-management.jar
```

The exact Angular build output directory depends on the Angular CLI configuration.

---

## 4. Project Folder Structure

```text
clothes-management/
│
├── backend/
│   ├── pom.xml
│   ├── Dockerfile
│   │
│   └── src/
│       ├── main/
│       │   ├── java/com/store/management/
│       │   │   ├── config/
│       │   │   ├── common/
│       │   │   ├── security/
│       │   │   │
│       │   │   ├── products/
│       │   │   │   ├── controller/
│       │   │   │   ├── service/
│       │   │   │   ├── repository/
│       │   │   │   ├── entity/
│       │   │   │   ├── dto/
│       │   │   │   └── mapper/
│       │   │   │
│       │   │   ├── inventory/
│       │   │   ├── sales/
│       │   │   ├── dashboard/
│       │   │   ├── tickets/
│       │   │   └── users/
│       │   │
│       │   └── resources/
│       │       ├── application.yml
│       │       ├── application-local.yml
│       │       ├── db/
│       │       │   └── migration/
│       │       └── static/
│       │
│       └── test/
│           └── java/com/store/management/
│
├── frontend/
│   ├── angular.json
│   ├── package.json
│   ├── tsconfig.json
│   │
│   └── src/
│       ├── app/
│       │   ├── core/
│       │   │   ├── services/
│       │   │   ├── guards/
│       │   │   ├── interceptors/
│       │   │   └── models/
│       │   │
│       │   ├── shared/
│       │   │   ├── components/
│       │   │   ├── pipes/
│       │   │   └── directives/
│       │   │
│       │   ├── features/
│       │   │   ├── dashboard/
│       │   │   ├── inventory/
│       │   │   ├── products/
│       │   │   ├── sales/
│       │   │   ├── history/
│       │   │   ├── tickets/
│       │   │   └── users/
│       │   │
│       │   ├── layouts/
│       │   └── app.routes.ts
│       │
│       ├── assets/
│       ├── environments/
│       ├── styles.css
│       └── main.ts
│
├── storage/
│   ├── images/
│   │   └── stock/
│   ├── tickets/
│   ├── backups/
│   └── logs/
│
├── deployment/
│   ├── docker-compose.yml
│   ├── scripts/
│   │   ├── start.bat
│   │   ├── stop.bat
│   │   └── backup.bat
│   └── config/
│
├── documentation/
│   ├── database/
│   ├── architecture/
│   └── api/
│
├── .gitignore
└── README.md
```

### Backend module responsibilities

| Module | Responsibilities |
|---|---|
| `products` | Product types, models, colors, sizes, references, and product variants |
| `inventory` | Stock entries, stock exits, adjustments, and stock movement history |
| `sales` | Cart validation, sale creation, discounts, payments, and stock deduction |
| `dashboard` | Daily, monthly, and yearly revenue statistics |
| `tickets` | A6 PDF receipt generation |
| `users` | User accounts, roles, and permissions |
| `common` | Shared exceptions, API responses, utilities, and common components |

---

## 5. Important Data and Business Rules

### Products and variants

Keep products and product variants as separate entities.

A product represents a clothing model. A variant represents a sellable combination such as color and size.

Example:

```text
Product: Oversize T-shirt
  ├── Variant: Black / S
  ├── Variant: Black / M
  ├── Variant: Black / L
  ├── Variant: White / S
  └── Variant: White / M
```

Each sellable variant should have its own reference, price where applicable, and stock quantity. Shoe variants must support shoe sizes. Other product categories may use their own size options or no size at all.

### Stock tracking

Do not rely only on a mutable `count` field.

Maintain stock movement records for:

- Stock entries.
- Sales-related stock exits.
- Manual adjustments.
- Returns, if supported.

The current stock quantity can be maintained on the variant for efficient queries, while the movement table preserves the audit trail.

### Sales and historical prices

A sale item must preserve a snapshot of the sold product information at the time of sale. Do not rely on the current product or variant price to display old sales.

Suggested sale-item snapshot fields:

```text
product_name
product_reference
color
size
quantity
unit_price
discount
final_unit_price
line_total
```

When a sale is confirmed, the sale record, sale items, payment information, and stock deductions must be handled in a single database transaction.

Prevent overselling by checking and locking or atomically updating the relevant stock records within the transaction.

### Product deletion and references

Prefer soft deletion or archival rather than physically deleting products that have been used in sales.

A product or variant with zero stock should be hidden from the active inventory and sales selection screens if that is the desired business rule, but it must remain available in historical records.

A reference can be reused only according to an explicit business rule. Historical sales must remain unambiguous even if a reference is reused later. Consider using a unique internal variant ID and a separate reference lifecycle.

### Images and file storage

Store image files outside the application's source code and outside the packaged JAR.

Example:

```text
storage/images/stock/
```

Store the generated filename or relative storage path in PostgreSQL, not the image binary itself, unless there is a specific reason to use database binary storage.

Use generated unique filenames to avoid collisions. The image path may be null when a product has no image.

### A6 receipts

Generate PDF receipts using Apache PDFBox.

The receipt should include:

- Store information.
- Sale number.
- Sale date and time.
- Product name and reference.
- Color and size where relevant.
- Quantity.
- Unit price.
- Discount.
- Total amount.
- Payment details, if applicable.

A6 page size is 105 × 148 mm. Actual printing behavior depends on the printer and operating system configuration.

---

## 6. Local Deployment and Operations

### Main PC

The main PC hosts:

- Spring Boot and Embedded Tomcat.
- The compiled Angular frontend.
- PostgreSQL.
- Product images.
- Generated PDF receipts.
- Database backups and application logs.

### Client PCs

Client PCs only need:

- A web browser.
- A connection to the same local network.

They access the application using the main PC's local IP address.

### Operational requirements

- Configure a stable local IP address or DHCP reservation for the main PC.
- Configure the firewall to allow the application port only from the trusted local network.
- Run PostgreSQL and the application automatically at startup.
- Keep storage paths outside the JAR.
- Configure automated database backups.
- Test backup restoration regularly.
- Use an UPS where possible to protect the main PC from power interruptions.
- Restrict access to administrative functions through user roles and permissions.

### Availability limitation

If the main PC stops working, clients will lose access to the application.

A backup allows recovery but does not provide automatic failover. If uninterrupted or near-uninterrupted service is required, plan a secondary host and a properly configured PostgreSQL replication and failover strategy. This is a separate infrastructure requirement and should not be assumed to exist just because there are multiple client PCs.

---

## 7. Development Principles

- Use a Modular Monolith; do not introduce microservices without a concrete need.
- Keep frontend and backend source code separated.
- Use REST DTOs rather than exposing JPA entities directly.
- Keep business logic in services, not controllers.
- Use database transactions for sale and stock operations.
- Use Flyway for all schema changes.
- Avoid automatic schema mutation in production; use Hibernate schema validation.
- Add unit and integration tests for critical inventory and sales workflows.
- Paginate inventory and sales-history endpoints.
- Store monetary values using `NUMERIC`/`DECIMAL` in PostgreSQL and `BigDecimal` in Java, never floating-point types.
- Store timestamps consistently and display them in the store's local timezone.
- Keep secrets and environment-specific configuration outside version control.

---

## 8. Final Technology Summary

```text
Backend:          Java 21 + Spring Boot 4.x
API:              Spring Web MVC (REST)
ORM:              Spring Data JPA + Hibernate
Security:         Spring Security
Validation:       Jakarta Validation
Migrations:       Flyway
API Documentation: Springdoc OpenAPI
Backend Tests:    JUnit 5 + Mockito

Frontend:         Angular + TypeScript
Frontend Build:   Angular CLI + esbuild
Styling:          Tailwind CSS
UI Components:    Angular Material
HTTP:             Angular HttpClient
Async / Streams:  RxJS
Forms:            Angular Reactive Forms
Charts:           Apache ECharts

Database:         PostgreSQL
PDF Generation:   Apache PDFBox
HTTP Server:      Embedded Tomcat
Build:            Maven
Version Control:  Git
Local Setup:      Docker Compose (optional)
Deployment:       One main PC + multiple LAN clients
```
