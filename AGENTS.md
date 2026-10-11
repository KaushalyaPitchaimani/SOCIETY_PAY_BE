# SocietyPay Backend — AI Engineering Rules

## Project
Node.js + TypeScript + Express 5 + PostgreSQL + Prisma 7.

## Architecture

Use:

Route
  ↓
Controller
  ↓
Service
  ↓
Prisma / DB

Feature modules live under:

src/modules/<feature>/

Example:

src/modules/auth/
  auth.routes.ts
  auth.controller.ts
  auth.service.ts
  auth.validation.ts

## Rules

1. Follow existing project patterns before introducing new abstractions.
2. Keep business logic out of controllers.
3. Controllers handle HTTP concerns only.
4. Services contain business logic and DB operations.
5. Validate external input with Zod.
6. Never trust client-provided payment amounts.
7. Money is always stored as integer paise.
8. Use Prisma transactions for multi-write payment operations.
9. Resident userId must come from authenticated JWT.
10. Admin routes require authentication + ADMIN role.
11. Never expose passwordHash.
12. Preserve API response contract.

## API Contract

Success:

{
  statusCode,
  message,
  payload
}

Errors:

{
  statusCode,
  message
}

Validation errors may include:

{
  statusCode,
  message,
  errors
}

## Important Business Rules

- Arrears must be cleared before normal payments.
- Monthly ledger has unique(userId, month, year).
- Payment webhook must be HMAC verified.
- Webhook processing must be idempotent.
- Late fee is calculated server-side using IST.
- Yearly plans are separate from multi-month payments.
- Admin accounts are never created through registration.

## Before changing code

1. Inspect existing implementation.
2. Find related route/controller/service.
3. Check Prisma schema.
4. Check existing patterns.
5. Make the smallest change necessary.
6. Run relevant tests/typecheck.
7. Report files changed and verification performed.

## References

Business requirements:
SocietyPay_PRD_v5.md

Architecture:
project-structure.md