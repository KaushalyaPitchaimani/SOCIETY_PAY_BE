**SocietyPay**

Society Maintenance Management System

Product Requirements Document | Version 5.0

_Stack: Node.js + Express + PostgreSQL (Supabase) + Prisma + Razorpay + Nodemailer + Next.js_

_v5.0 changes: All field names camelCase (payload = DB column names). All responses: { statusCode, message, payload }. Errors: { statusCode, message }._

# **1\. Naming & Response Conventions**

These two rules apply to every single API in this document without exception.

## **1.1 camelCase Everywhere**

**Rule: Every field name in request bodies, response payloads, and database columns uses camelCase.**

Request body fields: camelCase e.g. roomNumber, passwordHash, isVerified

Response payload fields: camelCase e.g. userId, paidAt, lateFee

Database column names: camelCase e.g. roomNumber, createdAt, monthsCovered

URL path params: camelCase e.g. :paymentId, :orderId, :userId

Query params: camelCase e.g. ?startMonth=8&startYear=2025

NO snake_case anywhere. The field name you send in the request is exactly the same

field name stored in the database. Zero translation layer needed.

## **1.2 Unified Response Structure**

Every API response - success or error - follows this exact shape:

// SUCCESS RESPONSE

{

"statusCode": 200, // HTTP status code (number)

"message": "Human readable description of what happened",

"payload": { ... } // the actual data. null if nothing to return.

}

// ERROR RESPONSE (no payload field on errors)

{

"statusCode": 400, // HTTP status code matching the HTTP response status

"message": "Human readable error description"

}

// VALIDATION ERROR (400)

{

"statusCode": 400,

"message": "Validation failed",

"errors": \[

{ "field": "roomNumber", "message": "Room number is required" },

{ "field": "mobile", "message": "Must be a valid 10-digit Indian mobile number" }

\]

}

## **1.3 Status Code Reference**

| **Code** | **Name**         | **When Used**                                                                         |
| -------- | ---------------- | ------------------------------------------------------------------------------------- |
| 200      | OK               | Successful GET, POST (non-create), PATCH                                              |
| 201      | Created          | Successful POST that creates a new resource (register, create-order, offline payment) |
| 202      | Accepted         | Request accepted but processing not complete (PDF still generating)                   |
| 400      | Bad Request      | Validation errors, malformed request body, gap in months array                        |
| 401      | Unauthorized     | Missing JWT, expired JWT, blacklisted JWT                                             |
| 402      | Payment Required | Arrears exist and must be cleared before this payment type is allowed                 |
| 403      | Forbidden        | Authenticated but not allowed (non-admin on admin route, wrong user for receipt)      |
| 404      | Not Found        | Resource does not exist (token not found, payment not found)                          |
| 409      | Conflict         | Duplicate (room already registered, month already paid, active yearly plan exists)    |
| 410      | Gone             | Token already used or expired                                                         |
| 500      | Server Error     | Unexpected server error. Never expose internal error details to client.               |

## **1.4 camelCase Field Name Master Reference**

These are all the field names used across requests, responses, and the database. The same name is used in all three places.

| **camelCase Field**    | **Type** | **Where Used**                                                |
| ---------------------- | -------- | ------------------------------------------------------------- |
| roomNumber             | String   | users table, register request, all user responses             |
| passwordHash           | String   | users table only. Never returned in any response.             |
| isVerified             | Boolean  | users table, login check, admin residents list                |
| isActive               | Boolean  | users table, login check                                      |
| createdAt              | DateTime | all tables, all responses where timestamp is shown            |
| updatedAt              | DateTime | users, payments, yearlyPlans tables                           |
| userId                 | String   | FK in all child tables, all responses referencing a user      |
| paymentId              | String   | FK in ledger/receipts, URL param :paymentId, responses        |
| amountPaise            | Int      | payments, monthlyLedger, yearlyPlans tables and responses     |
| latFeePaise            | Int      | payments, monthlyLedger tables and responses                  |
| monthsCovered          | Json     | payments table - array of { month, year } objects             |
| razorpayOrderId        | String   | payments table, create-order response, status poll            |
| razorpayPaymentId      | String   | payments table, webhook payload, payment detail response      |
| paidAt                 | DateTime | payments table, payment history response                      |
| startMonth / startYear | Int      | yearlyPlans table, create-order request for yearly type       |
| endMonth / endYear     | Int      | yearlyPlans table, yearly plan status response                |
| emailStatus            | Enum     | receipts table: PENDING \| SENT \| FAILED \| FAILED_PERMANENT |
| retryCount             | Int      | receipts table, incremented by retry queue                    |
| expiresAt              | DateTime | emailVerifications table                                      |
| usedAt                 | DateTime | emailVerifications table. null = not yet used.                |
| invalidatedAt          | DateTime | tokenBlacklist table                                          |
| actorId                | String   | auditLog table - the admin who performed the action           |
| entityType             | String   | auditLog table - e.g. "payment", "user"                       |
| entityId               | String   | auditLog table - the ID of the affected record                |

# **2\. Executive Summary**

SocietyPay replaces WhatsApp screenshot + manual Excel tracking with a self-serve web portal. Residents register once per flat, pay maintenance for any number of months, and receive automated PDF receipts by email. The committee admin gets a real-time dashboard with collection status, defaulter lists, offline payment logging, and one-click reminder emails.

# **3\. Pricing Rules**

| **Rule**                | **Amount**                | **Detail**                                                         |
| ----------------------- | ------------------------- | ------------------------------------------------------------------ |
| Monthly maintenance     | ₹1,200 / month            | Base charge per flat per month.                                    |
| Multi-month payment     | ₹1,200 × N                | Any N months. lateFee per overdue month individually.              |
| Yearly plan (12 months) | ₹14,400 flat              | Creates yearlyPlans DB record. No lateFee ever.                    |
| Late fee                | +₹100 per month           | Applied per month whose 10th has passed in IST. Future months: ₹0. |
| Arrears rule            | Clear ALL past dues first | Cannot pay current/future months while any past month unpaid.      |
| Arrears lateFee         | ₹100 per missed month     | Not a flat ₹100 total. Each missed month adds ₹100 independently.  |
| All amounts in paise    | 1 ₹ = 100 paise           | ₹1,200 stored as 120000. Never floats for money.                   |

# **4\. Database Schema**

All table and column names are camelCase in Prisma. Supabase stores them as-is. The same camelCase names are used in API request bodies and response payloads - no translation needed.

## **4.1 users**

model User {

id String @id @default(uuid())

roomNumber String @unique

name String

email String @unique

mobile String

passwordHash String // bcrypt hash - NEVER returned in any response

role Role @default(RESIDENT) // RESIDENT | ADMIN

isVerified Boolean @default(false)

isActive Boolean @default(true)

createdAt DateTime @default(now())

updatedAt DateTime @updatedAt

}

## **4.2 payments**

model Payment {

id String @id @default(uuid())

userId String

type PaymentType // MONTHLY | MULTI_MONTH | YEARLY | ARREARS_CLEARANCE

amountPaise Int // total including lateFee

latFeePaise Int @default(0) // total late fees in this payment

monthsCovered Json // \[{ month: 8, year: 2025 }\]

status PaymentStatus // PENDING | CONFIRMED | FAILED | DISPUTED | EXPIRED

razorpayOrderId String? @unique

razorpayPaymentId String? @unique // set after webhook confirms

source PaymentSource @default(ONLINE) // ONLINE | OFFLINE

paymentReference String? // GPay ref for offline payments

note String? // admin note for offline

paidAt DateTime?

createdAt DateTime @default(now())

updatedAt DateTime @updatedAt

}

## **4.3 monthlyLedger**

model MonthlyLedger {

id String @id @default(uuid())

userId String

paymentId String

month Int // 1-12

year Int // e.g. 2025

amountPaise Int

latFeePaise Int @default(0)

source PaymentSource @default(ONLINE)

createdAt DateTime @default(now())

@@unique(\[userId, month, year\]) // THE most important constraint

}

## **4.4 yearlyPlans**

model YearlyPlan {

id String @id @default(uuid())

userId String

paymentId String

startMonth Int

startYear Int

endMonth Int

endYear Int

totalPaise Int @default(1440000) // ₹14,400

status PlanStatus @default(ACTIVE) // ACTIVE | EXPIRED

createdAt DateTime @default(now())

updatedAt DateTime @updatedAt

}

## **4.5 receipts**

model Receipt {

id String @id @default(uuid())

userId String

paymentId String

pdfUrl String?

emailedTo String

emailStatus EmailStatus @default(PENDING) // PENDING|SENT|FAILED|FAILED_PERMANENT

retryCount Int @default(0)

sentAt DateTime?

createdAt DateTime @default(now())

}

## **4.6 emailVerifications**

model EmailVerification {

id String @id @default(uuid())

userId String

token String @unique

type VerificationType // SIGNUP | PASSWORD_RESET

expiresAt DateTime

usedAt DateTime? // null = not yet used

createdAt DateTime @default(now())

}

## **4.7 tokenBlacklist**

model TokenBlacklist {

id String @id @default(uuid())

token String @unique

invalidatedAt DateTime @default(now())

}

## **4.8 auditLog**

model AuditLog {

id String @id @default(uuid())

actorId String // admin userId who performed action

action String // e.g. "offlinePaymentLogged"

entityType String // e.g. "payment"

entityId String?

metadata Json?

createdAt DateTime @default(now()) // append-only - no updates ever

}

# **5\. Authentication**

Handles resident registration, email verification, login, logout, and password reset. JWT is stored in an httpOnly cookie. Every protected route reads the JWT automatically. Admin accounts are seeded via migration script - never via any API.

## **5.1 How It Works**

- Registration creates an unverified account (isVerified: false) and sends a 24-hour verification link.
- Resident clicks link → isVerified becomes true. Cannot log in before verifying.
- Login sets JWT cookie (7-day expiry). httpOnly + secure in production.
- Logout clears cookie AND adds token to tokenBlacklist. Stolen token cannot be reused.
- Forgot password: 15-minute single-use reset link. Same response regardless of whether email exists.
- role field in register request body is ignored. Always set to RESIDENT server-side.

## **5.2 APIs to Build**

| **Method** | **Route**                   | **Purpose**                                                                           |
| ---------- | --------------------------- | ------------------------------------------------------------------------------------- |
| **POST**   | /auth/register              | Create resident account. Validate unique roomNumber + email. Send verification email. |
| **GET**    | /auth/verify/:token         | Activate account after email link click. Token: single-use, 24h expiry.               |
| **POST**   | /auth/login                 | Authenticate. Set JWT httpOnly cookie. Return user details (no token in body).        |
| **POST**   | /auth/logout                | Clear JWT cookie. Add token to tokenBlacklist.                                        |
| **POST**   | /auth/forgot-password       | Send reset link. Identical response for registered and unregistered emails.           |
| **POST**   | /auth/reset-password/:token | Set new password. Token: single-use, 15min expiry.                                    |

## **5.3 API Details**

5.3.1 **POST** /api/v1/auth/register **- Public**

Creates a new resident account. Validates unique roomNumber and email at DB level. Hashes password (bcrypt rounds:12). Sends email verification link. Account inactive until link clicked.

**Request Body**

{

"name": "Rahul Sharma",

"roomNumber": "A-204",

"email": "<rahul@gmail.com>",

"mobile": "9876543210",

"password": "Test@1234"

}

**Response (all responses follow: { statusCode, message, payload })**

// 201 Created

{

"statusCode": 201,

"message": "Registration successful! Please check your email to verify your account.",

"payload": {

"id": "uuid",

"name": "Rahul Sharma",

"email": "<rahul@gmail.com>",

"roomNumber": "A-204",

"isVerified": false,

"createdAt": "2025-08-15T10:00:00.000Z"

}

}

// 409 - roomNumber already taken

{ "statusCode": 409, "message": "Room A-204 is already registered." }

// 409 - email already taken

{ "statusCode": 409, "message": "An account with this email already exists." }

// 400 - validation errors

{

"statusCode": 400,

"message": "Validation failed",

"errors": \[

{ "field": "mobile", "message": "Must be a valid 10-digit Indian mobile number" }

\]

}

⚠ role is hardcoded to RESIDENT server-side. Sending role in body has zero effect.

5.3.2 **GET** /api/v1/auth/verify/:token **- Public**

Activates the account. Token is the 64-char hex string in the verification email link. Marks token usedAt = now() and sets isVerified = true - both in one DB transaction.

**Response (all responses follow: { statusCode, message, payload })**

// 200 OK

{

"statusCode": 200,

"message": "Email verified successfully! You can now log in.",

"payload": null

}

// 404 - token not found

{ "statusCode": 404, "message": "Invalid verification link." }

// 410 - already used

{ "statusCode": 410, "message": "This link has already been used. Please log in." }

// 410 - expired (24 hours)

{ "statusCode": 410, "message": "This verification link has expired. Please register again." }

⚠ No request body. Token is in the URL path only.

5.3.3 **POST** /api/v1/auth/login **- Public**

Authenticates the resident. Checks isActive, isVerified, then bcrypt.compare for password. Sets JWT as httpOnly cookie. Never returns the JWT in the response body.

**Request Body**

{

"email": "<rahul@gmail.com>",

"password": "Test@1234"

}

**Response (all responses follow: { statusCode, message, payload })**

// 200 OK - cookie "jwt" set automatically by server

{

"statusCode": 200,

"message": "Login successful.",

"payload": {

"id": "uuid",

"name": "Rahul Sharma",

"email": "<rahul@gmail.com>",

"roomNumber": "A-204",

"role": "RESIDENT",

"isVerified": true

}

}

// 401 - wrong email or password (same message for both)

{ "statusCode": 401, "message": "Email or password is incorrect." }

// 403 - email not verified

{ "statusCode": 403, "message": "Please verify your email before logging in." }

// 403 - account disabled

{ "statusCode": 403, "message": "Your account has been disabled. Contact the admin." }

⚠ Same error message for wrong email and wrong password. Prevents email enumeration.

5.3.4 **POST** /api/v1/auth/logout **- JWT**

Clears the JWT cookie and inserts the token into tokenBlacklist. Every subsequent request with this token is rejected even if not expired.

**Response (all responses follow: { statusCode, message, payload })**

// 200 OK

{

"statusCode": 200,

"message": "Logged out successfully.",

"payload": null

}

⚠ No request body. Token read from httpOnly cookie automatically.

5.3.5 **POST** /api/v1/auth/forgot-password **- Public**

Sends a password reset link if the email exists. Invalidates previous unused reset tokens for this user. Always returns identical response regardless of whether email is registered.

**Request Body**

{

"email": "<rahul@gmail.com>"

}

**Response (all responses follow: { statusCode, message, payload })**

// 200 OK - always, even if email not registered

{

"statusCode": 200,

"message": "If an account with that email exists, a reset link has been sent.",

"payload": null

}

⚠ Identical response for registered and unregistered emails. Correct security behaviour.

5.3.6 **POST** /api/v1/auth/reset-password/:token **- Public**

Sets a new password using the 15-minute single-use token from the reset email. Updates passwordHash and sets usedAt in one DB transaction.

**Request Body**

{

"password": "NewPass@5678",

"confirmPassword": "NewPass@5678"

}

**Response (all responses follow: { statusCode, message, payload })**

// 200 OK

{

"statusCode": 200,

"message": "Password reset successful! You can now log in.",

"payload": null

}

// 410 - expired (15 minutes)

{ "statusCode": 410, "message": "This link has expired. Password reset links are valid for 15 minutes." }

// 410 - already used

{ "statusCode": 410, "message": "This link has already been used. Request a new reset link." }

// 400 - passwords do not match

{

"statusCode": 400,

"message": "Validation failed",

"errors": \[{ "field": "confirmPassword", "message": "Passwords do not match." }\]

}

# **6\. Outstanding Balance**

The outstanding balance drives every payment screen. Always computed server-side. Outstanding = Total Amount Owed − Total Amount Paid. Positive = owes money. Negative = credit.

## **6.1 Scenarios**

| **Scenario**                      | **Calculation**  | **outstandingDisplay**  |
| --------------------------------- | ---------------- | ----------------------- |
| All paid, no arrears              | ₹1,200 − ₹1,200  | "₹0"                    |
| Current month unpaid before 10th  | ₹1,200 − ₹0      | "+₹1,200"               |
| Current month unpaid after 10th   | ₹1,300 − ₹0      | "+₹1,300"               |
| 4 months unpaid (all after 10th)  | 4×₹1,300         | "+₹5,200"               |
| Paid 3 months in advance          | ₹3,600 − ₹3,600  | "₹0 (covered till Oct)" |
| Yearly: paid Jan, checking Feb    | ₹2,400 − ₹14,400 | "−₹12,000"              |
| Yearly: paid Jan, checking Apr    | ₹4,800 − ₹14,400 | "−₹9,600"               |
| Yearly expired, new month started | ₹1,200 owed      | "+₹1,200"               |

## **6.2 APIs to Build**

| **Method** | **Route**                       | **Purpose**                                                             |
| ---------- | ------------------------------- | ----------------------------------------------------------------------- |
| **GET**    | /payments/outstanding           | screenState + signed outstandingPaise. Call first on every page load.   |
| **GET**    | /payments/outstanding/breakdown | Month-by-month unpaid breakdown. Drives arrears table and month picker. |
| **GET**    | /payments/preview               | Preview exact cost before confirming. Call on every selection change.   |

## **6.3 API Details**

6.3.1 **GET** /api/v1/payments/outstanding **- JWT**

Returns the resident's complete financial status. screenState tells the frontend which of the 7 screens to render.

**Response (all responses follow: { statusCode, message, payload })**

// 200 OK - example: 4 months arrears

{

"statusCode": 200,

"message": "Outstanding balance retrieved.",

"payload": {

"screenState": "ARREARS",

"outstandingPaise": 520000,

"outstandingDisplay": "+₹5,200",

"arrearsCount": 4,

"arrearsTotalPaise": 520000,

"currentMonth": {

"month": 8, "year": 2025,

"isPaid": false, "lateFeeApplies": true

},

"yearlyPlan": null

}

}

// 200 OK - example: yearly plan active

{

"statusCode": 200,

"message": "Outstanding balance retrieved.",

"payload": {

"screenState": "YEARLY_ACTIVE",

"outstandingPaise": -960000,

"outstandingDisplay": "−₹9,600",

"arrearsCount": 0,

"yearlyPlan": {

"start": "Jan 2025", "end": "Dec 2025",

"monthsUsed": 4, "creditRemainingPaise": 960000

}

}

}

// screenState values:

// ALL_CLEAR | DUE_BEFORE_10 | DUE_AFTER_10 | ARREARS | YEARLY_ACTIVE | YEARLY_EXPIRED

6.3.2 **GET** /api/v1/payments/outstanding/breakdown **- JWT**

Returns month-by-month breakdown of every unpaid month. Each entry has base + latFee separately. Used to render the arrears table and multi-month selector.

**Response (all responses follow: { statusCode, message, payload })**

// 200 OK

{

"statusCode": 200,

"message": "Breakdown retrieved.",

"payload": {

"unpaidMonths": \[

{

"month": 4, "year": 2025, "label": "Apr 2025",

"amountPaise": 120000, "latFeePaise": 10000,

"totalPaise": 130000, "status": "ARREAR"

},

{

"month": 8, "year": 2025, "label": "Aug 2025",

"amountPaise": 120000, "latFeePaise": 10000,

"totalPaise": 130000, "status": "CURRENT"

}

\],

"arrearsTotalPaise": 130000,

"grandTotalPaise": 260000

}

}

6.3.3 **GET** /api/v1/payments/preview **- JWT**

Previews exact cost before resident confirms. All amounts recalculated server-side. Call on every selection change. Query params only - no body.

**Request Body**

// Query params:

GET /payments/preview?type=multiMonth&months=3&startMonth=8&startYear=2025

// type: monthly | multiMonth | yearly | arrearsClearance

// monthly: ?type=monthly&month=8&year=2025

// multiMonth: ?type=multiMonth&months=3&startMonth=8&startYear=2025

// yearly: ?type=yearly&startMonth=8&startYear=2025

// arrearsClearance: ?type=arrearsClearance

**Response (all responses follow: { statusCode, message, payload })**

// 200 OK - multiMonth 3 months

{

"statusCode": 200,

"message": "Payment preview calculated.",

"payload": {

"type": "multiMonth",

"months": \[

{ "month": 8, "year": 2025, "label": "Aug 2025",

"amountPaise": 120000, "latFeePaise": 10000, "totalPaise": 130000 },

{ "month": 9, "year": 2025, "label": "Sep 2025",

"amountPaise": 120000, "latFeePaise": 0, "totalPaise": 120000 },

{ "month": 10, "year": 2025, "label": "Oct 2025",

"amountPaise": 120000, "latFeePaise": 0, "totalPaise": 120000 }

\],

"grandTotalPaise": 370000,

"grandTotalDisplay": "₹3,700"

}

}

// 402 - arrears exist

{ "statusCode": 402, "message": "Clear arrears first before making this payment." }

⚠ latFeePaise is 0 for future months regardless of when you pay.

# **7\. Payments**

Four payment types: monthly, multiMonth (any N months), yearly (12 months, creates yearlyPlans record), arrearsClearance (all past dues atomically). All amounts calculated server-side. Frontend amount is never trusted.

## **7.1 Payment Decision Tree**

1. Resident opens payment page. Frontend calls GET /payments/outstanding.
2. If screenState = ARREARS: show arrears screen only. One button: "Pay ₹X - Clear All Dues". No other type available.
3. If no arrears: resident selects type and months. Frontend calls GET /payments/preview for total.
4. Resident confirms. Frontend calls POST /payments/create-order. Server recalculates amount. Returns razorpayOrderId.
5. Frontend opens Razorpay modal. Resident pays.
6. Razorpay fires webhook to POST /payments/verify. Server verifies HMAC. Inserts payment + monthlyLedger rows in one transaction. Generates PDF. Sends email.
7. Frontend polls GET /payments/status/:orderId every 3 seconds until status = CONFIRMED.

## **7.2 Multi-Month Rules**

- Any N months. Months must be contiguous starting from next unpaid month. Gaps rejected.
- latFeePaise applied per month individually if that month's 10th has passed in IST.
- Future months always have latFeePaise = 0 regardless of payment date.
- multiMonth does NOT create a yearlyPlans record. Only type: yearly does that.
- If any arrears exist, multiMonth is blocked until arrearsClearance is completed.

## **7.3 APIs to Build**

| **Method** | **Route**                     | **Purpose**                                                               |
| ---------- | ----------------------------- | ------------------------------------------------------------------------- |
| **POST**   | /payments/create-order        | Create Razorpay order. Server calculates amount. Returns razorpayOrderId. |
| **POST**   | /payments/verify              | Razorpay webhook. HMAC verify → DB insert → PDF → email. Idempotent.      |
| **GET**    | /payments/status/:orderId     | Poll payment status. Frontend polls every 3s while PROCESSING.            |
| **GET**    | /payments/history             | Paginated payment history for logged-in resident.                         |
| **GET**    | /payments/history/:paymentId  | Full detail of one payment including monthsCovered breakdown.             |
| **GET**    | /receipts/:paymentId/download | Stream PDF receipt. Returns 202 if still generating.                      |
| **GET**    | /yearly-plan/status           | Active yearlyPlan details: start/end, monthsUsed, creditRemainingPaise.   |

## **7.4 API Details**

7.4.1 **POST** /api/v1/payments/create-order **- JWT**

Creates a Razorpay order with server-calculated amount. Frontend sends payment type and selected months. Server validates arrears, recalculates total, creates order, returns razorpayOrderId. Frontend uses this to open Razorpay modal.

**Request Body**

// monthly

{ "type": "monthly", "month": 8, "year": 2025 }

// multiMonth - any N contiguous months from next unpaid

{

"type": "multiMonth",

"months": \[

{ "month": 8, "year": 2025 },

{ "month": 9, "year": 2025 },

{ "month": 10, "year": 2025 }

\]

}

// yearly - exactly 12 months, creates yearlyPlans record

{ "type": "yearly", "startMonth": 8, "startYear": 2025 }

// arrearsClearance - server builds list from DB, no extra params

{ "type": "arrearsClearance" }

**Response (all responses follow: { statusCode, message, payload })**

// 201 Created

{

"statusCode": 201,

"message": "Payment order created.",

"payload": {

"razorpayOrderId": "order_RAZORPAY_ID",

"amountPaise": 370000,

"amountDisplay": "₹3,700",

"razorpayKey": "rzp_live_xxxx",

"monthsCovered": \[

{ "month": 8, "year": 2025, "totalPaise": 130000 },

{ "month": 9, "year": 2025, "totalPaise": 120000 },

{ "month": 10,"year": 2025, "totalPaise": 120000 }

\]

}

}

// 402 - arrears exist (type was not arrearsClearance)

{

"statusCode": 402,

"message": "You have unpaid dues. Please clear all arrears before making a new payment.",

"payload": {

"arrearsMonths": \["Apr 2025", "May 2025"\],

"arrearsTotalPaise": 260000

}

}

// 409 - month already paid

{ "statusCode": 409, "message": "August 2025 is already paid." }

// 409 - active yearlyPlan exists

{ "statusCode": 409, "message": "You already have an active yearly plan until Dec 2025." }

// 400 - gap in months array

{ "statusCode": 400, "message": "Months must be contiguous. Gap detected between May and July 2025." }

⚠ amountPaise is NEVER taken from the request. Always recalculated server-side.

⚠ IST server time used for latFee check. Client timezone never trusted.

7.4.2 **POST** /api/v1/payments/verify **- HMAC (Razorpay)**

Razorpay webhook. MUST use express.raw() parser. HMAC-SHA256 verified before any DB write. Inserts payment + all monthlyLedger rows in one transaction. Generates PDF. Queues email. Idempotent: same razorpayPaymentId processed twice = no-op.

**Request Body**

// Razorpay sends automatically. x-razorpay-signature header included.

{

"event": "payment.captured",

"payload": {

"payment": { "entity": {

"id": "pay_RAZORPAY_PAYMENT_ID",

"order_id": "order_RAZORPAY_ORDER_ID",

"amount": 370000,

"status": "captured"

}}

}

}

**Response (all responses follow: { statusCode, message, payload })**

// 200 OK (always return 200 to Razorpay, including on duplicates)

{ "statusCode": 200, "message": "Webhook processed.", "payload": null }

// 400 - invalid HMAC

{ "statusCode": 400, "message": "Invalid webhook signature." }

⚠ Do NOT apply rate limiting to this route. Razorpay retries for up to 24 hours.

⚠ UNIQUE(razorpayPaymentId) prevents duplicate monthlyLedger rows on retry.

7.4.3 **GET** /api/v1/payments/status/:orderId **- JWT**

Polls payment status after Razorpay modal closes. Frontend polls every 3 seconds while screenState = PROCESSING.

**Response (all responses follow: { statusCode, message, payload })**

// 200 OK - waiting for webhook

{

"statusCode": 200,

"message": "Payment is being processed.",

"payload": { "status": "PENDING" }

}

// 200 OK - confirmed

{

"statusCode": 200,

"message": "Payment confirmed.",

"payload": {

"status": "CONFIRMED",

"paymentId": "uuid",

"monthsPaid": \["Aug 2025", "Sep 2025", "Oct 2025"\],

"receiptUrl": "/receipts/uuid/download"

}

}

// 200 OK - failed

{

"statusCode": 200,

"message": "Payment was not completed.",

"payload": { "status": "FAILED" }

}

7.4.4 **GET** /api/v1/payments/history **- JWT**

Paginated payment history for the logged-in resident. userId always from JWT payload, never from query params.

**Request Body**

// Query params: ?page=1&limit=10

**Response (all responses follow: { statusCode, message, payload })**

// 200 OK

{

"statusCode": 200,

"message": "Payment history retrieved.",

"payload": {

"total": 8, "page": 1, "limit": 10,

"payments": \[

{

"id": "uuid",

"type": "MULTI_MONTH",

"amountPaise": 370000,

"amountDisplay": "₹3,700",

"monthsCovered": \["Aug 2025", "Sep 2025", "Oct 2025"\],

"status": "CONFIRMED",

"paidAt": "2025-08-15T10:32:00.000Z",

"receiptReady": true

}

\]

}

}

7.4.5 **GET** /api/v1/receipts/:paymentId/download **- JWT**

Streams PDF receipt for the payment. Verifies payment belongs to requesting user.

**Response (all responses follow: { statusCode, message, payload })**

// 200 OK - PDF streamed

Content-Type: application/pdf

Content-Disposition: attachment; filename="receipt-uuid.pdf"

// 202 Accepted - still generating

{

"statusCode": 202,

"message": "Receipt is being generated. Try again in a moment.",

"payload": null

}

// 403 - payment belongs to different user

{ "statusCode": 403, "message": "You do not have access to this receipt." }

7.4.6 **GET** /api/v1/yearly-plan/status **- JWT**

Returns active yearlyPlan details if one exists.

**Response (all responses follow: { statusCode, message, payload })**

// 200 OK - active plan

{

"statusCode": 200,

"message": "Yearly plan status retrieved.",

"payload": {

"hasActivePlan": true,

"planId": "uuid",

"start": "Jan 2025",

"end": "Dec 2025",

"monthsUsed": 8,

"creditRemainingPaise": 480000,

"creditDisplay": "−₹4,800",

"expiresAt": "2025-12-31",

"daysUntilExpiry": 138

}

}

// 200 OK - no active plan

{

"statusCode": 200,

"message": "No active yearly plan.",

"payload": { "hasActivePlan": false }

}

# **8\. Email & PDF Receipts**

All emails via Nodemailer + Gmail SMTP. PDFs generated server-side with PDFKit as an in-memory Buffer, attached directly to the email. Email sending is async - a failure does not block payment confirmation. A retry queue (cron every 15 min) retries failed emails up to 3 times.

## **8.1 Email Types**

| **Email**        | **Trigger**                      | **Content**                                                                  |
| ---------------- | -------------------------------- | ---------------------------------------------------------------------------- |
| Verification     | POST /auth/register              | Link to /auth/verify/:token. Expires 24h.                                    |
| Password reset   | POST /auth/forgot-password       | Link to /auth/reset-password/:token. Expires 15min.                          |
| Payment receipt  | Webhook payment.captured         | PDF attached. monthsCovered, amountPaise, latFeePaise, razorpayPaymentId.    |
| Arrears receipt  | Arrears webhook confirmed        | Single PDF covering all cleared months with per-month latFeePaise breakdown. |
| Reminder         | POST /admin/reminders/send       | Months overdue, totalOwedPaise, direct payment link.                         |
| Renewal reminder | Cron: 30 days before plan expiry | Plan expiresAt, renewal options, payment link.                               |

# **9\. Admin Panel**

All admin endpoints require JWT cookie AND role = ADMIN. Admin accounts are seeded via migration script only - never creatable via any API.

## **9.1 APIs to Build**

| **Method** | **Route**                          | **Purpose**                                                                                 |
| ---------- | ---------------------------------- | ------------------------------------------------------------------------------------------- |
| **GET**    | /admin/dashboard                   | Monthly collection summary: paid, pending, amountCollected, collectionPercent.              |
| **GET**    | /admin/defaulters                  | Residents who have not paid for given month. Excludes yearlyPlan holders.                   |
| **GET**    | /admin/residents                   | All residents with payment status. Filterable by status, searchable by roomNumber.          |
| **GET**    | /admin/residents/:userId           | One resident's full history: payments, monthlyLedger, outstandingPaise, yearlyPlan.         |
| **GET**    | /admin/ledger/export               | CSV download: roomNumber, name, amountPaise, latFeePaise, source, paymentReference, paidAt. |
| **POST**   | /admin/payments/offline            | Log manual GPay/cash payment. Single or multiMonth. Writes to auditLog.                     |
| **PATCH**  | /admin/payments/:paymentId/dispute | Mark payment as DISPUTED with reason. No hard deletes. Writes to auditLog.                  |
| **GET**    | /admin/payments/:paymentId         | Full payment detail including razorpayOrderId, razorpayPaymentId, emailStatus.              |
| **POST**   | /admin/reminders/send              | Email defaulters. Re-fetches list at send time. Returns sent/skipped/failed counts.         |
| **GET**    | /admin/audit-log                   | Paginated immutable log. Filter by action, actorId, entityType, date range.                 |

## **9.2 API Details**

9.2.1 **GET** /api/v1/admin/dashboard **- Admin**

Monthly collection summary. All amounts in paise.

**Request Body**

// Query params (optional): ?month=8&year=2025 (defaults to current month)

**Response (all responses follow: { statusCode, message, payload })**

// 200 OK

{

"statusCode": 200,

"message": "Dashboard data retrieved.",

"payload": {

"month": "Aug 2025",

"totalFlats": 120,

"paidOnline": 80,

"paidOffline": 10,

"onYearlyPlan": 15,

"pending": 15,

"totalCollectedPaise": 10800000,

"totalExpectedPaise": 14400000,

"collectionPercent": 75.0,

"totalLateFeesPaise": 100000

}

}

9.2.2 **GET** /api/v1/admin/defaulters **- Admin**

Residents who have not paid for the given month. Excludes residents whose active yearlyPlan covers that month.

**Request Body**

// Query params: ?month=8&year=2025

**Response (all responses follow: { statusCode, message, payload })**

// 200 OK

{

"statusCode": 200,

"message": "Defaulters retrieved.",

"payload": {

"count": 15,

"defaulters": \[

{

"userId": "uuid",

"name": "Priya Nair",

"roomNumber": "B-101",

"mobile": "9876543210",

"email": "<priya@gmail.com>",

"monthsOverdue": 3,

"totalOwedPaise": 390000,

"lastPaidAt": "2025-04-30T00:00:00.000Z"

}

\]

}

}

⚠ Re-fetch at reminder send time. Someone may have paid in the last few minutes.

9.2.3 **POST** /api/v1/admin/payments/offline **- Admin**

Logs a manual GPay or cash payment. Checks for duplicate month. Supports single or multi-month. Every offline payment creates an auditLog row with actorId, action = "offlinePaymentLogged", metadata.

**Request Body**

{

"userId": "uuid",

"type": "multiMonth",

"months": \[

{ "month": 8, "year": 2025 },

{ "month": 9, "year": 2025 }

\],

"amountPaise": 240000,

"paymentReference": "GPay txn ID or UPI ref",

"note": "Paid at society office on 10 Aug"

}

**Response (all responses follow: { statusCode, message, payload })**

// 201 Created

{

"statusCode": 201,

"message": "Offline payment logged successfully.",

"payload": {

"paymentId": "uuid",

"monthsLogged": \["Aug 2025", "Sep 2025"\]

}

}

// 409 - month already paid

{ "statusCode": 409, "message": "August 2025 is already paid for Room B-101." }

9.2.4 **POST** /api/v1/admin/reminders/send **- Admin**

Sends reminder emails to defaulters. Empty userId array = send to all current defaulters. Re-fetches list at send time.

**Request Body**

{

"month": 8,

"year": 2025,

"userIds": \[\]

}

**Response (all responses follow: { statusCode, message, payload })**

// 200 OK

{

"statusCode": 200,

"message": "Reminders sent.",

"payload": { "sent": 13, "skipped": 2, "failed": 0 }

}

// skipped = paid between defaulter query and email send

9.2.5 **GET** /api/v1/admin/audit-log **- Admin**

Paginated immutable log of all admin actions. Append-only table - no row is ever updated or deleted.

**Request Body**

// Query params: ?page=1&action=offlinePaymentLogged&from=2025-01-01&to=2025-08-31

**Response (all responses follow: { statusCode, message, payload })**

// 200 OK

{

"statusCode": 200,

"message": "Audit log retrieved.",

"payload": {

"total": 47, "page": 1,

"logs": \[

{

"id": "uuid",

"actorId": "uuid",

"actorName": "Society Admin",

"action": "offlinePaymentLogged",

"entityType": "payment",

"entityId": "uuid",

"metadata": { "roomNumber": "B-101", "months": \["Aug 2025"\], "amountPaise": 120000 },

"createdAt": "2025-08-10T09:15:00.000Z"

}

\]

}

}

# **10\. Payment Screen States**

Frontend reads screenState from GET /payments/outstanding payload and renders the matching screen.

**State 1 - ALL_CLEAR**

No arrears, current month paid. Show next dueDate. Option to prepay future months.

APIs: GET /payments/outstanding

**State 2 - DUE_BEFORE_10**

Current month unpaid, before 10th, no arrears. Show amountPaise = 120000. Month picker for advance payment.

APIs: GET /payments/outstanding → GET /payments/preview → POST /payments/create-order

**State 3 - DUE_AFTER_10**

Current month unpaid, after 10th, no arrears. Show amountPaise + latFeePaise = 130000. Month picker still available for future months (latFeePaise = 0 on those).

APIs: GET /payments/outstanding → GET /payments/preview → POST /payments/create-order

**State 4 - ARREARS (critical)**

One or more past months unpaid. Show full breakdown from GET /payments/outstanding/breakdown.

Single "Pay ₹X - Clear All Dues" button. No other type available. Yearly plan option hidden.

After payment: redirect to State 2 or 3.

APIs: GET /payments/outstanding → GET /payments/outstanding/breakdown →

POST /payments/create-order (type: arrearsClearance) → GET /payments/status/:orderId

**State 5 - YEARLY_ACTIVE**

Active yearlyPlan covers current month. Show creditRemainingPaise, monthsUsed, daysUntilExpiry.

APIs: GET /yearly-plan/status

**State 6 - YEARLY_EXPIRED**

Plan expired, new month started. Show renewal options.

APIs: GET /payments/outstanding → GET /payments/preview → POST /payments/create-order

**State 7 - PROCESSING**

razorpayOrderId created, modal closed, webhook not yet received. Show spinner.

APIs: GET /payments/status/:orderId (every 3 seconds)

# **11\. Edge Cases & Security**

| **Risk**                      | **How**                              | **Prevention**                                                         |
| ----------------------------- | ------------------------------------ | ---------------------------------------------------------------------- |
| Amount tampering              | Frontend sends amountPaise: 1        | Server ignores. Recalculates from DB always.                           |
| Double payment race           | Two taps, two orders for same month  | UNIQUE(userId, month, year) on monthlyLedger. Second insert fails.     |
| Fake Razorpay webhook         | POST false payment confirmation      | HMAC-SHA256 verified before any DB write.                              |
| Webhook retry duplicate       | Razorpay sends same webhook twice    | UNIQUE(razorpayPaymentId). Second call is no-op.                       |
| Skip arrears via multiMonth   | Send months starting after arrears   | Server checks arrears before accepting any non-arrearsClearance order. |
| Gap in months array           | Send \[Aug, Oct\] skipping Sep       | Server validates contiguous months. Returns 400.                       |
| Late fee clock manipulation   | Change device clock to before 10th   | Date read from server in IST. Client timezone never trusted.           |
| Yearly plan to clear arrears  | Buy yearly hoping it wipes past dues | Server checks arrears before yearly purchase. Returns 402.             |
| Two active yearlyPlans        | Buy second plan before first expires | Server checks for ACTIVE yearlyPlan row. Returns 409.                  |
| JWT after logout              | Reuse stolen token                   | tokenBlacklist checked on every request. Blacklisted = 401.            |
| Access other resident data    | GET /payments/history?userId=other   | userId always from JWT payload. Query param ignored for residents.     |
| Admin role via API            | Register with role: ADMIN in body    | role hardcoded to RESIDENT in controller. Body role ignored.           |
| Float money errors            | ₹1200.10 + ₹100.20 = wrong value     | All amounts in paise (integers). Never floats for money.               |
| Yearly plan in defaulter list | Plan holder appears as defaulter     | Defaulter query joins yearlyPlans and excludes covered months.         |

# **12\. Complete API Summary (26 Endpoints)**

All prefixed with /api/v1. All responses: { statusCode, message, payload }. Errors: { statusCode, message }.

## **Auth (6)**

| **Method** | **Route**                   | **Purpose**                                                         |
| ---------- | --------------------------- | ------------------------------------------------------------------- |
| **POST**   | /auth/register              | Create account. Unique roomNumber + email. Send verification email. |
| **GET**    | /auth/verify/:token         | Activate account via email link.                                    |
| **POST**   | /auth/login                 | Authenticate. Set JWT httpOnly cookie.                              |
| **POST**   | /auth/logout                | Clear cookie. Add to tokenBlacklist.                                |
| **POST**   | /auth/forgot-password       | Send reset link. Same response regardless of email existence.       |
| **POST**   | /auth/reset-password/:token | Set new password. 15-min single-use token.                          |

## **Outstanding Balance (3)**

| **Method** | **Route**                       | **Purpose**                                                                |
| ---------- | ------------------------------- | -------------------------------------------------------------------------- |
| **GET**    | /payments/outstanding           | screenState + outstandingPaise. Call first on every page load.             |
| **GET**    | /payments/outstanding/breakdown | Month-by-month unpaid with amountPaise + latFeePaise per month.            |
| **GET**    | /payments/preview               | Preview grandTotalPaise before confirming. Call on every selection change. |

## **Payments (7)**

| **Method** | **Route**                     | **Purpose**                                                                        |
| ---------- | ----------------------------- | ---------------------------------------------------------------------------------- |
| **POST**   | /payments/create-order        | Create Razorpay order. Types: monthly \| multiMonth \| yearly \| arrearsClearance. |
| **POST**   | /payments/verify              | Razorpay webhook. HMAC → monthlyLedger insert → PDF → email. Idempotent.           |
| **GET**    | /payments/status/:orderId     | Poll status every 3s while PROCESSING.                                             |
| **GET**    | /payments/history             | Paginated history. userId from JWT, never query param.                             |
| **GET**    | /payments/history/:paymentId  | Full detail of one payment.                                                        |
| **GET**    | /receipts/:paymentId/download | Stream PDF. 202 if still generating.                                               |
| **GET**    | /yearly-plan/status           | Active yearlyPlan: monthsUsed, creditRemainingPaise, daysUntilExpiry.              |

## **Admin (10)**

| **Method** | **Route**                          | **Purpose**                                                                  |
| ---------- | ---------------------------------- | ---------------------------------------------------------------------------- |
| **GET**    | /admin/dashboard                   | Collection summary: totalFlats, paidOnline, paidOffline, collectionPercent.  |
| **GET**    | /admin/defaulters                  | Unpaid residents for month. Excludes yearlyPlan holders.                     |
| **GET**    | /admin/residents                   | All residents. Filter by status. Search by roomNumber.                       |
| **GET**    | /admin/residents/:userId           | Full resident history: payments, monthlyLedger, outstandingPaise.            |
| **GET**    | /admin/ledger/export               | CSV: roomNumber, amountPaise, latFeePaise, source, paymentReference, paidAt. |
| **POST**   | /admin/payments/offline            | Log offline payment. Single or multiMonth. Writes to auditLog.               |
| **PATCH**  | /admin/payments/:paymentId/dispute | Mark DISPUTED. No deletion. Writes to auditLog.                              |
| **GET**    | /admin/payments/:paymentId         | Full payment detail including razorpayOrderId, razorpayPaymentId.            |
| **POST**   | /admin/reminders/send              | Email defaulters. Re-fetch list at send time. Return sent/skipped/failed.    |
| **GET**    | /admin/audit-log                   | Paginated auditLog. Filter by action, actorId, date range.                   |

_SocietyPay PRD v5.0 - camelCase everywhere | { statusCode, message, payload } on every response | 26 APIs_