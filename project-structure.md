# SOCIETY-PAY-BE Project Structure

Based on the project dependencies and configuration files, here is the overview of the backend application's structure:
Overview of the backend application architecture, directory structure, module breakdown, and tech stack for **SOCIETY-PAY-BE**.

---

## Directory Structure

```text
SOCIETY-PAY-BE/
├── src/                    # Source code directory
│   ├── app.ts              # Express application setup and routing
│   └── server.ts           # Main application entry point (runs Express server)
├── prisma/                 # Database ORM directory (Prisma)
│   └── schema.prisma       # Database schema definition
├── node_modules/           # Installed npm dependencies
├── .env                    # Environment variables (secrets, DB URL, etc.)
├── package.json            # Project metadata and scripts
├── package-lock.json       # Dependency versions lockfile (if using npm)
└── tsconfig.json           # TypeScript compiler configuration
├── prisma/                                  # Prisma ORM & Database configuration
│   ├── migrations/                          # Generated SQL database migrations
│   │   └── 20260403142712_init/             # Initial database migration
│   └── schema.prisma                        # Prisma data models & relation definitions
│
├── src/                                     # Application source code
│   ├── app.ts                               # Express app initialization, global middleware & route registration
│   ├── server.ts                            # Application entry point & HTTP listener
│   ├── test.ts                              # DB connection sanity test script
│   │
│   ├── config/                              # App and environment configurations
│   ├── middleware/                          # Custom Express middleware (auth, validation, etc.)
│   │
│   ├── db/                                  # Raw database connections
│   │   └── db.ts                            # PostgreSQL connection pool (`pg` Pool)
│   │
│   ├── prisma/                              # Prisma client initialization & adapter
│   │   └── client.ts                        # Configures PrismaClient with PrismaPg adapter
│   │
│   ├── generated/                           # Auto-generated code (e.g. Prisma client)
│   │   └── prisma/                          # Custom-output Prisma generated client & models
│   │
│   ├── modules/                             # Domain-driven feature modules
│   │   ├── auth/                            # Authentication & authorization module
│   │   │   ├── auth.controller.ts           # Handles HTTP requests & response formats
│   │   │   ├── auth.routes.ts               # Auth API route definitions (/api/v1/auth)
│   │   │   └── auth.service.ts              # Auth business logic (register, login, verify, token handling)
│   │   │
│   │   └── outstanding-payment/             # Resident dues & payments module
│   │       ├── outstanding-payment.controller.ts # Payment HTTP route handlers
│   │       ├── outstanding-payment.routes.ts     # Payment routes (/api/v1/payments)
│   │       ├── outstanding-payment.service.ts    # Outstanding balance calculation & payment logic
│   │       └── outstanding-payment.validation.ts # Zod validation schemas for payment requests
│   │
│   └── utils/                               # Shared utility functions
│       ├── hash.ts                          # Password hashing & comparison (bcrypt)
│       ├── jwt.ts                           # JWT token signing & verification utilities
│       └── token.ts                         # Cryptographic random token generation
│
├── .env                                     # Environment variables & secrets (DATABASE_URL, JWT_SECRET, etc.)
├── .gitignore                               # Files & directories excluded from git
├── package.json                             # Dependencies, scripts, and project metadata
├── package-lock.json                        # Locked versions of dependencies
├── prisma.config.ts                         # Prisma 7 configuration file (migrations, datasource)
├── project-structure.md                     # Project architecture & directory structure reference
├── SocietyPay_PRD_v5.md                     # Product Requirements Document (PRD v5)
└── tsconfig.json                            # TypeScript compiler configuration
```

---

## Architectural Pattern

The project follows a **modular, controller-service architecture**:

- **Routes (`*.routes.ts`)**: Defines endpoint paths, HTTP verbs, and binds route-specific middlewares (auth guards, validation).
- **Controllers (`*.controller.ts`)**: Handles incoming HTTP requests, unpacks headers/params/body, calls appropriate services, and returns formatted JSON responses.
- **Services (`*.service.ts`)**: Encapsulates core business logic, database queries (Prisma/pg), and calculations.
- **Validation (`*.validation.ts`)**: Defines request body/query validation rules using **Zod**.
- **Utils (`src/utils/`)**: Reusable helper functions for encryption, hashing, and token operations.

---

## Key Modules & Features

### 1. Authentication (`src/modules/auth/`)
- User registration with password hashing (`bcrypt`)
- Email verification workflow
- User login / logout with cookie & JWT support
- Forgot password & reset password workflows

### 2. Outstanding Payments (`src/modules/outstanding-payment/`)
- Outstanding balance queries for residents
- Month-by-month dues breakdown
- Payment preview calculation before transaction initiation

### 3. Database Layer (`prisma/` & `src/prisma/`, `src/db/`)
- PostgreSQL database hosted with connection pooling
- Prisma ORM configured with `@prisma/adapter-pg` driver adapter
- Schema defines `User`, `EmailVerification`, and `TokenBlacklist` models with custom enums (`Role`, `VerificationType`)

---

## Key Technologies
- **Runtime:** Node.js
- **Language:** TypeScript (`typescript`, `ts-node-dev`)
- **Web Framework:** Express
- **Database ORM:** Prisma (`@prisma/client`) with PostgreSQL (`pg`)
- **Authentication:** bcrypt & jsonwebtoken
- **Validation:** Zod
- **Environment:** dotenv

| Technology | Purpose |
| :--- | :--- |
| **Node.js** | Backend runtime environment |
| **TypeScript** | Static typing & modern JavaScript features |
| **Express 5** | High-performance web framework |
| **Prisma ORM 7** | Type-safe database client and migrations |
| **PostgreSQL (`pg`)** | Relational database & driver |
| **@prisma/adapter-pg** | Prisma driver adapter for PostgreSQL connection pooling |
| **Zod** | Schema definition and data validation |
| **jsonwebtoken** | JWT generation and verification |
| **bcrypt** | Secure password hashing |
| **cookie-parser** | HTTP cookie parsing middleware |
| **cors** | Cross-Origin Resource Sharing middleware |
| **dotenv** | Environment variable management |
| **ts-node-dev** | Development server with auto-restart on changes |

---

## Available Scripts

- `npm run dev`: Starts the development server with live reload via `ts-node-dev` on `src/server.ts`.