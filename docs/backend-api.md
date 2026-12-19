# Frosty Terrace POS: Backend API Specification

**For:** backend team
**Frontend:** Next.js app in this repository (`src/`), currently running on an in-browser mock
**Status:** proposed contract. The frontend already calls these exact routes when `NEXT_PUBLIC_API_MODE=http`.

This document describes every module, endpoint, payload and business rule the frontend relies on. The mock backend in `src/lib/mock/server.ts` is a working reference implementation of the same rules; when this document and the mock disagree, raise it so we fix one of them.

---

## Contents

1. [How the frontend connects](#1-how-the-frontend-connects)
2. [Conventions](#2-conventions)
3. [Core business rules](#3-core-business-rules)
4. [Data models](#4-data-models)
5. [Auth](#5-auth)
6. [Staff accounts](#6-staff-accounts)
7. [Settings](#7-settings)
8. [Menu](#8-menu)
9. [Customers](#9-customers)
10. [Orders](#10-orders)
11. [Audit log](#11-audit-log)
12. [Reports](#12-reports)
13. [Exports](#13-exports)
14. [Endpoint summary](#14-endpoint-summary)
15. [Open points for the backend team](#15-open-points-for-the-backend-team)

---

## 1. How the frontend connects

| Setting | Value |
| --- | --- |
| `NEXT_PUBLIC_API_MODE` | `http` to use the real API (anything else uses the mock) |
| `NEXT_PUBLIC_API_URL` | Base URL, for example `https://api.frostyterrace.pk/v1`. All paths below are relative to it. |

- The frontend and API live on different origins, so the API must send **CORS** headers allowing the frontend origin, the `Authorization` and `Content-Type` request headers, and the methods `GET, POST, PATCH, DELETE`.
- The single integration point on the frontend is `src/lib/api/http-adapter.ts`. If a path or field name must change, change it there; nothing else in the UI needs to move.

---

## 2. Conventions

### Format

- JSON request and response bodies, `Content-Type: application/json`.
- Field names are **camelCase**.
- Optional fields may be omitted or `null`; the frontend treats both as absent.

### Types

| Kind | Format | Example |
| --- | --- | --- |
| IDs | Opaque strings. Any format is fine (UUID, ULID, prefixed). | `"ord_8f2k1"` |
| Money | **Integer PKR**, no decimals, no currency symbol | `2000` |
| Timestamps | ISO 8601 in UTC | `"2026-12-19T16:43:10.000Z"` |
| Business date | `YYYY-MM-DD` (see [3.1](#31-business-date)) | `"2026-12-19"` |
| Quantities | Positive integers | `2` |

### Authentication header

Every endpoint except `POST /auth/login` requires:

```
Authorization: Bearer <token>
```

### Errors

Any non-2xx response should have this body:

```json
{ "message": "Amount received is less than the order total", "code": "PAYMENT_SHORT" }
```

- `message` is **shown to staff as-is** in a toast or inline, so write it as a plain, human sentence.
- `code` is optional and only for logging and debugging.
- For field validation, an optional `fields` object is welcome: `{ "fields": { "username": "Already taken" } }`. The frontend does not use it yet.

| Status | Meaning in this app |
| --- | --- |
| `400` / `422` | Validation failed |
| `401` | Missing, expired or revoked token. **The frontend signs the user out and shows the sign-in screen** for any 401 outside `/auth/login`. |
| `403` | Account deactivated (on sign-in) |
| `404` | Record not found |
| `409` | Conflict with current state (order no longer running, username taken, already paid) |
| `429` | Too many sign-in attempts |
| `204` | Success with no body (logout, change password, reset password) |

### Audit attribution

Every write is performed by the signed-in staff member identified from the token. The backend records the actor on the audit event and on the relevant records (`createdBy`, `payment.actorId`). **The frontend never sends an actor ID.**

---

## 3. Core business rules

These come from the PRD and apply across modules. Please read them before the endpoints.

### 3.1 Business date

- Timezone: **Asia/Karachi** (`settings.timezone`).
- A business day starts at `settings.dayStartHour` (default **4**, meaning 04:00) and ends one second before the same time the next day.
  - Example with 4: business date `2026-12-19` runs from `2026-12-19 04:00:00` to `2026-12-20 03:59:59` Karachi time.
  - An order created at 01:30 on 20 December belongs to business date `2026-12-19`.
- An order's `businessDate` is **assigned once, at creation**, and never changes, even if the order completes after the cutoff or the setting changes later.
- All reports and filters (`from`, `to`, `businessDate`) filter by the order's `businessDate`, not by calendar date.
- Changing `dayStartHour` only affects orders created afterwards.

### 3.2 Revenue

- Revenue counts **completed and paid orders only**.
- Running and cancelled orders never count toward revenue.
- Payment method split (cash / online) uses the payment recorded on completed orders.

### 3.3 Visits

- A **visit** is one completed order linked to a customer.
- Running and cancelled orders do not count as visits.

### 3.4 Customers

- Names are **not unique**. Two customers called "Ali Raza" are two records.
- **Never auto-merge** customers. Matching is the staff member's choice in the UI.

### 3.5 Prices

- Every order line stores both `basePrice` (the menu price at the moment the line was added) and `unitPrice` (the actual selling price).
- `unitPrice` can be changed on running orders and every change is audited.
- Order history always uses the stored `unitPrice`; later menu price changes never rewrite history.
- A "price adjustment" is any line where `unitPrice != basePrice`.

### 3.6 Shisha

- A shisha is built per order from one or more **flavors**. Flavors are menu items with `categoryId: "shisha"`.
- **Default price** = the **highest** base price among the selected flavors, **not the sum**. Staff may override the price.
- **Normalisation:** a combination is identified by its sorted, de-duplicated flavor IDs, so Mint + Paan and Paan + Mint are the same combination.
  - Suggested `comboKey`: sorted flavor IDs joined with `+`.
  - Suggested display `name`: flavor names in alphabetical order joined with ` + `.
- **Consolidation:** when adding a shisha whose `comboKey` **and** `unitPrice` both match an existing line on the same order, increase that line's quantity. If the price differs, create a separate line.
- The same consolidation applies to food and drink lines: same `menuItemId` **and** same `unitPrice` means merge.

### 3.7 Order lifecycle

```
running ──checkout──▶ completed (paid)
   │
   └──cancel───────▶ cancelled (unpaid)
```

- Only **running** orders can change (items, quantities, prices). Anything else returns `409`.
- Completing requires at least one item and a payment (see [10.8](#108-checkout-complete-an-order)).
- Paid orders cannot be cancelled.
- There is no "reopen". There are no split payments, discounts module, receipts or payment gateway in this release.

### 3.8 Audit log

- Append-only and **immutable**. No API may edit or delete audit events.
- Every state change listed in [11.2](#112-event-types) must write an event in the same transaction as the change.

---

## 4. Data models

The canonical TypeScript definitions are in `src/lib/types.ts`. Summaries below.

### Staff

```ts
{
  id: string;
  name: string;            // "Areeba Khan"
  initials: string;        // "AK", derived from name
  username: string;        // unique, lowercase, /^[a-z0-9._@+-]{3,64}$/ (a handle or an email address)
  active: boolean;         // inactive accounts cannot sign in
  createdAt: string;
  lastSignInAt?: string;
}
```

**Never return password hashes** or any credential material.

### Settings

```ts
{
  businessName: string;    // "Frosty Terrace"
  timezone: string;        // "Asia/Karachi" (read-only in the UI)
  dayStartHour: number;    // 0..8
  currency: "PKR";
}
```

### MenuCategory / MenuItem

```ts
MenuCategory { id: "food" | "beverage" | "shisha"; name: string; active: boolean }

MenuItem {
  id: string;
  categoryId: "food" | "beverage" | "shisha";
  name: string;
  description?: string;
  basePrice: number;       // > 0
  available: boolean;      // unavailable items cannot be added to orders
  imageUrl?: string;       // http(s) URL
  createdAt: string;
  updatedAt: string;
}
```

### Customer

```ts
Customer { id; name; createdAt; updatedAt }

CustomerWithStats extends Customer {
  visits: number;          // completed orders, all time
  lastVisitAt?: string;    // completedAt of the latest completed order
}
```

### Order

```ts
Order {
  id: string;
  number: number;               // human order number, sequential, unique (e.g. 2186)
  customerId?: string;
  customerName?: string;        // snapshot; see 9.3
  tableNumber?: string;         // free text, e.g. "15"
  status: "running" | "completed" | "cancelled";
  paymentStatus: "unpaid" | "paid";
  businessDate: string;         // YYYY-MM-DD, set at creation, never changes
  items: OrderItem[];
  payments: Payment[];          // 0 or 1 entries in this release
  subtotal: number;             // sum of lineTotal
  total: number;                // equal to subtotal (no tax or discount module)
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  createdBy: string;            // staff id
}

OrderItem {
  id: string;
  orderId: string;
  kind: "menu" | "shisha";
  category: "food" | "beverage" | "shisha";
  menuItemId?: string;          // for kind "menu"
  name: string;                 // snapshot of item name, or shisha combo name
  basePrice: number;            // menu price when added (shisha: highest flavor price)
  unitPrice: number;            // actual selling price
  quantity: number;             // >= 1
  lineTotal: number;            // unitPrice * quantity
  notes?: string;
  flavors?: { id: string; flavorId: string; flavorName: string }[];  // shisha only
  comboKey?: string;            // shisha only, normalised key
  addedAt: string;
}

Payment {
  id: string;
  orderId: string;
  amount: number;               // equals order total
  amountReceived: number;       // cash handed over; change = amountReceived - amount
  method: "cash" | "online";
  status: "received";
  paidAt: string;
  actorId: string;
}
```

### AuditEvent

```ts
{
  id: string;
  type: AuditEventType;                  // see 11.2
  entity: "order" | "customer" | "menu_item" | "settings" | "staff";
  entityId: string;
  entityLabel: string;                   // "#2186", a customer name, a staff name
  actorId: string;
  actorName: string;                     // snapshot at the time of the event
  at: string;
  prev?: string;                         // previous value, as text
  next?: string;                         // new value, as text
  details?: string;                      // extra context, as text
}
```

`prev`, `next` and `details` are display strings. Money values are plain integers as text (`"2000"`) so the UI can format them.

---

## 5. Auth

Single role. Every account has the same permissions. Role-based access is out of scope for this release.

### 5.1 Sign in

`POST /auth/login` (public)

```json
{ "username": "areeba", "password": "••••••••", "remember": false }
```

**200**

```json
{
  "token": "opaque-or-jwt",
  "expiresAt": "2026-12-20T04:07:00.000Z",
  "user": { "id": "stf_areeba", "name": "Areeba Khan", "initials": "AK", "username": "areeba", "active": true, "createdAt": "...", "lastSignInAt": "..." }
}
```

Rules:

- `username` is matched case-insensitively (store lowercase).
- **Session length:**
  - `remember: false` → **12 hours** (one shift).
  - `remember: true` → **30 days** (trusted till).
- On success, set `lastSignInAt` and write an `auth.signed_in` audit event. Put `"Remembered device"` in `details` when `remember` is true.
- Return the **same message** for an unknown username and a wrong password, so usernames can't be discovered: `"Username or password is incorrect"` (401).
- Deactivated account → `403` `"This account is deactivated. Ask a colleague to reactivate it."`
- **Throttling:** after 5 failed attempts for a username, lock that username for 5 minutes → `429` `"Too many attempts. Try again in 5 minutes."`. Also rate-limit per IP.

The frontend stores the token in `sessionStorage`, or in `localStorage` when `remember` is true, and sends it as a bearer token. It does not read the token's contents, so opaque tokens and JWTs both work. If you prefer httpOnly cookies instead, tell us and we will switch the adapter.

### 5.2 Sign out

`POST /auth/logout` → **204**

Revokes the current token server-side and writes `auth.signed_out`. The frontend clears its token even if this call fails.

### 5.3 Current user

`GET /auth/me` → **200** `Staff`

Called on every app load to restore the session. Return **401** if the token is missing, expired, revoked, or belongs to a deactivated account.

### 5.4 Change own password

`POST /auth/change-password`

```json
{ "currentPassword": "••••••••", "newPassword": "••••••••" }
```

→ **204**

- Wrong current password → `422` `"Current password is incorrect"`.
- New password must be **at least 8 characters** → `422`.
- New password must differ from the current one → `422`.
- Writes `auth.password_changed`.
- Other sessions of this user may stay valid.

### 5.5 Token and password requirements

- Hash passwords with **argon2id or bcrypt**. Never store or log plain text.
- Tokens must be revocable: logout, password reset and deactivation all end sessions immediately.
- All traffic over HTTPS.

---

## 6. Staff accounts

Any signed-in user can manage accounts (single role).

### 6.1 List

`GET /staff` → **200** `Staff[]`, active accounts first, then by name.

### 6.2 Create

`POST /staff`

```json
{ "name": "Saad Qureshi", "username": "saad", "password": "temporary-pass" }
```

→ **201** `Staff`

- `name`: required, trimmed, internal whitespace collapsed.
- `username`: required, lowercase, `/^[a-z0-9._@+-]{3,64}$/` (a plain handle or an email address), unique → `409` `Username "saad" is already taken`.
- `password`: required, at least 8 characters.
- Derive `initials` from the first letters of the first two name words.
- Writes `staff.created` with `next: username`.

### 6.3 Update

`PATCH /staff/:id`

```json
{ "name": "Saad Q.", "username": "saadq", "active": false }
```

All fields are optional. → **200** `Staff`

- Same validation as create.
- A user **cannot deactivate their own account** → `409` `"You cannot deactivate your own account"`.
- Deactivating revokes all of that user's sessions immediately.
- Deactivated users keep their history. Audit events and orders still show their name.
- Writes `staff.updated` with a readable `details` string, for example `"name: Saad Qureshi to Saad Q.; deactivated"`. Write nothing if nothing changed.
- `password` in this body is **ignored**. Use reset instead.

### 6.4 Reset someone's password

`POST /staff/:id/reset-password`

```json
{ "password": "new-temporary-pass" }
```

→ **204**

- At least 8 characters.
- Revokes all sessions of that user.
- Writes `staff.password_reset`.
- The UI disables this for your own account (use change password instead). The backend may allow or reject it.

---

## 7. Settings

### 7.1 Get

`GET /settings` → **200** `Settings`

Called right after sign-in. The UI uses `timezone` and `dayStartHour` to label business days.

### 7.2 Update

`PATCH /settings`

```json
{ "businessName": "Frosty Terrace", "dayStartHour": 5 }
```

→ **200** `Settings`

- `dayStartHour`: integer between **0 and 8** → else `422` `"Business day must start between 00:00 and 08:00"`.
- `timezone` and `currency` are read-only in this release; ignore them or reject with 422.
- Writes `settings.updated` with `prev`/`next` describing the change, for example `prev: "day starts 4:00"`, `next: "day starts 5:00"`.
- Existing orders keep their `businessDate` (rule [3.1](#31-business-date)).

---

## 8. Menu

### 8.1 Categories

`GET /menu/categories` → **200** `MenuCategory[]`

Fixed set: `food`, `beverage`, `shisha`.

### 8.2 List items

`GET /menu/items` → **200** `MenuItem[]`

Return **all** items, including unavailable ones. The UI shows unavailable items greyed out.

### 8.3 Create item

`POST /menu/items`

```json
{ "categoryId": "shisha", "name": "Pineapple", "description": "", "basePrice": 2000, "available": true, "imageUrl": "https://..." }
```

→ **201** `MenuItem`

- `name` required.
- `basePrice` > 0.
- `imageUrl`, if present, must be http(s).
- Writes `menu.created` with `next: basePrice`.

### 8.4 Update item

`PATCH /menu/items/:id` with any subset of the create fields → **200** `MenuItem`

- Toggling availability is sent as `{ "available": false }`.
- Price changes affect **new** order lines only.
- Writes `menu.updated` with `prev`/`next` (for example a price change `"1800"` to `"2000"`, or an availability change).

Items are never hard-deleted (history refers to them). Mark them unavailable instead.

---

## 9. Customers

### 9.1 List / search

`GET /customers?search=ali` → **200** `CustomerWithStats[]`

- `search`: case-insensitive substring match on name. Empty means all.
- Sort by `visits` descending, then name.
- Include `visits` and `lastVisitAt` per rule [3.3](#33-visits).
- The new-order dialog calls this on every keystroke (debounced), so it should be fast. Index the name and cache the visit counts.

### 9.2 Create

`POST /customers`

```json
{ "name": "Hira Malik" }
```

→ **201** `Customer`

- Trim and collapse whitespace.
- Name required.
- **Duplicate names are allowed.**
- Writes `customer.created`.

### 9.3 Rename

`PATCH /customers/:id`

```json
{ "name": "Hira Malik Khan" }
```

→ **200** `Customer`

- Writes `customer.updated` with `prev: "name: <old>"`, `next: "name: <new>"`.
- Update `customerName` on that customer's **running** orders.
- Leave completed and cancelled orders with the name they had.

---

## 10. Orders

All order mutations return the **full updated `Order`** so the UI can replace its copy in one step.

### 10.1 List

`GET /orders` → **200** `Order[]`, newest first.

| Query | Values | Notes |
| --- | --- | --- |
| `status` | `running`, `completed`, `cancelled`, `all` | Default `all` |
| `from`, `to` | `YYYY-MM-DD` | Inclusive, by `businessDate`. The UI omits them for the Running tab so open tickets from any day show up. |
| `method` | `cash`, `online`, `all` | Payment method of completed orders |
| `search` | text | Matches order number (with or without `#`), customer name, or table (`"15"`, `"table 15"`, `"t15"`) |

The UI pages through results on the client today. If volumes grow, add `limit`/`offset` and we'll adopt them.

### 10.2 Get one

`GET /orders/:id` → **200** `Order` or **404**

### 10.3 Create

`POST /orders`

```json
{ "customerId": "cus_12" }
{ "newCustomerName": "Hira Malik", "tableNumber": "7" }
{ "tableNumber": "15" }
```

→ **201** `Order` with `status: "running"`, `paymentStatus: "unpaid"`, no items.

- At least **one of** a customer (`customerId` or `newCustomerName`) or a `tableNumber` is required → `422` `"Enter a customer name or a table number"`.
- `newCustomerName` creates a new customer record (writes `customer.created`) **without** checking for duplicates.
- `customerId` that doesn't exist → `404` `"Selected customer no longer exists"`.
- Assign `number` (next sequential order number) and `businessDate` (rule [3.1](#31-business-date)).
- Writes `order.created` with `details` such as `"Hira Malik, Table 7"`.

### 10.4 Add an item

`POST /orders/:id/items`

Food or drink:

```json
{ "kind": "menu", "menuItemId": "itm_burger", "quantity": 1 }
```

Optional `"unitPrice": 1100`; it defaults to the item's `basePrice`.

Shisha:

```json
{ "kind": "shisha", "flavorIds": ["itm_mint", "itm_paan"], "quantity": 1, "unitPrice": 2000 }
```

→ **200** `Order`

- Order must be running → else `409` `"Order #2186 is completed and can no longer change"`.
- `quantity` >= 1.
- Menu item must exist and be `available` → `422` `"Kiwi is marked unavailable"`.
- Shisha: every flavor ID must be a menu item with `categoryId: "shisha"`.
  - Line `basePrice` = the highest flavor `basePrice`.
  - `unitPrice` > 0.
- **Consolidate** per rule [3.6](#36-shisha): a matching line has its quantity increased instead of a new line being created.
- **Audit:**
  - New line → `item.added` with `next: "2 × Smash Beef Burger"` or `"1 × Shisha: Mint + Paan"`.
  - Merged into an existing line → `item.quantity_changed` with `prev`/`next` quantities and `details: <line name>`.
  - New shisha line whose `unitPrice` differs from its `basePrice` → also `item.price_changed`.
- Recalculate `lineTotal`, `subtotal`, `total`.

### 10.5 Change quantity

`PATCH /orders/:id/items/:lineId`

```json
{ "quantity": 3 }
```

→ **200** `Order`

- `quantity` <= 0 removes the line (same as [10.7](#107-remove-a-line)).
- Writes `item.quantity_changed` (`prev`, `next`, `details: line name`).

### 10.6 Change selling price

`PATCH /orders/:id/items/:lineId`

```json
{ "unitPrice": 1900 }
```

→ **200** `Order`

- Integer >= 0. Zero is allowed for complimentary items.
- `basePrice` stays unchanged.
- Writes `item.price_changed` with `prev: old unitPrice`, `next: new unitPrice`, `details: line name`.

The same PATCH route handles both quantity and price. The frontend sends one field per call.

### 10.7 Remove a line

`DELETE /orders/:id/items/:lineId`

Optional body `{ "reason": "Customer changed mind" }`. → **200** `Order`

- Writes `item.removed` with `prev: "2 × Mint Margarita"` and `details: reason`.
- The UI offers an "Undo" toast that simply re-adds the item through [10.4](#104-add-an-item).

### 10.8 Checkout (complete an order)

`POST /orders/:id/checkout`

```json
{ "method": "cash", "amountReceived": 6000 }
```

```json
{ "method": "online", "amountReceived": 5180 }
```

→ **200** `Order` with `status: "completed"`, `paymentStatus: "paid"`, `completedAt` set, and one `payments` entry.

- Order must be running and unpaid → `409`.
- Order must have at least one item → `422` `"Add at least one item before completing the order"`.
- `amountReceived` >= `total` → else `422` `"Amount received is less than the order total. Split payments are not supported"`.
- Online payments send `amountReceived` equal to the total.
- Record `Payment.amount = total` and `amountReceived` as given.
- **Do both in one transaction:** record the payment and complete the order.
- **Audit (two events, in this order):**
  1. `payment.recorded` with `next: total` and `details: "Cash, received 6000"` or `"Online"`.
  2. `order.completed`.

### 10.9 Cancel

`POST /orders/:id/cancel`

```json
{ "reason": "Customer left before service" }
```

The reason is optional. → **200** `Order` with `status: "cancelled"`, `cancelledAt`, `cancellationReason`.

- Only running, unpaid orders → `409` `"Paid orders cannot be cancelled"`.
- Writes `order.cancelled` with `details: reason`.

### 10.10 Concurrency

Several tills may edit the same running order. At minimum, run each mutation in a transaction that locks the order row, so consolidation and totals never race. Optimistic versioning (`If-Match` / `version`) is welcome; tell us if you add it.

---

## 11. Audit log

### 11.1 List

`GET /audit` → **200**

```json
{ "items": [AuditEvent, ...], "total": 1234 }
```

Newest first.

| Query | Notes |
| --- | --- |
| `search` | Case-insensitive match across `entityLabel`, `actorName`, `prev`, `next`, `details` |
| `type` | A single event type, or `all` |
| `types` | **Comma-separated** list of event types (used by the UI's grouped filters) |
| `from`, `to` | `YYYY-MM-DD` business dates of the event's `at` timestamp, using the business-day rule |
| `orderId` | Only events for this order (used by the order's Activity tab) |
| `offset`, `limit` | Paging. The UI requests 60 per page. **Exports request up to 100,000** (see [13](#13-exports)). |

There are no write endpoints. Events are created only as side effects of the actions above.

### 11.2 Event types

| Type | Entity | `prev` / `next` / `details` |
| --- | --- | --- |
| `order.created` | order | `details`: customer and table |
| `item.added` | order | `next`: `"2 × Name"` |
| `item.quantity_changed` | order | `prev`/`next`: quantities; `details`: line name |
| `item.price_changed` | order | `prev`/`next`: unit prices; `details`: line name |
| `item.removed` | order | `prev`: `"2 × Name"`; `details`: reason |
| `payment.recorded` | order | `next`: amount; `details`: `"Cash, received N"` or `"Online"` |
| `order.completed` | order | none |
| `order.cancelled` | order | `details`: reason |
| `customer.created` | customer | none |
| `customer.updated` | customer | `prev`/`next`: `"name: ..."` |
| `menu.created` | menu_item | `next`: base price |
| `menu.updated` | menu_item | `prev`/`next`: what changed |
| `settings.updated` | settings | `prev`/`next`: what changed |
| `auth.signed_in` | staff | `details`: `"Remembered device"` when applicable |
| `auth.signed_out` | staff | none |
| `auth.password_changed` | staff | none |
| `staff.created` | staff | `next`: username |
| `staff.updated` | staff | `details`: summary of changes |
| `staff.password_reset` | staff | none |

For order events, `entityLabel` is `"#<number>"` and `entityId` is the order id.

---

## 12. Reports

All report endpoints compute from **business dates**. Use the shared `Totals` shape:

```ts
Totals {
  revenue: number;            // completed + paid orders only
  cash: number;
  online: number;
  orders: number;             // all orders created in scope (running + completed + cancelled)
  completed: number;
  running: number;
  cancelled: number;
  averageOrderValue: number;  // revenue / completed, 0 when none
}

RankedEntry { key: string; label: string; quantity: number; sales: number }  // sales = sum of lineTotal
```

### 12.1 Dashboard

`GET /reports/dashboard?businessDate=2026-12-19` → **200** `DashboardData`

```ts
{
  businessDate: string;
  totals: Totals;                 // that business date
  previous: Totals;               // comparison, see below
  hourly: HourBucket[];           // exactly 24 entries
  popular: {
    food: RankedEntry[];          // key = menuItemId
    beverage: RankedEntry[];
    flavors: RankedEntry[];       // key = flavorId; a shisha counts once per flavor it contains
    combos: RankedEntry[];        // key = comboKey; multi-flavor shishas only
  };
  runningOrders: Order[];         // ALL running orders, any business date, oldest first
}

HourBucket {
  slot: number;                   // 0..23, hours since the business day started
  hour: number;                   // clock hour 0..23 in Karachi
  revenue: number;                // revenue of completed orders, bucketed by the hour the order was created
  orders: number;                 // orders created in that hour
}
```

- **`previous`:**
  - If `businessDate` is today, `previous` is the previous business day **up to the same time of day** ("vs this time yesterday").
  - For past dates, it is the full previous business day.
- **`popular`** uses all non-cancelled orders of the day (running included), so the board shows what is selling right now. Return the top 6 per list, sorted by quantity, then sales.
- **Flavor sales:** a mixed shisha's `lineTotal` is split evenly across its flavors for `flavors[].sales`; `quantity` counts the full shisha quantity once per flavor.
- The dashboard polls this endpoint every 60 seconds, so keep it fast.

### 12.2 Range report

`GET /reports/range?from=2026-12-14&to=2026-12-19` → **200** `RangeReport`

```ts
{
  range: { from: string; to: string };
  totals: Totals;
  series: { date: string; revenue: number; orders: number; cash: number; online: number }[];  // one per day, zeros included
  items: { food: RankedEntry[]; beverage: RankedEntry[]; shisha: RankedEntry[] };  // completed orders only
  flavors: RankedEntry[];
  combos: RankedEntry[];
  adjustments: PriceAdjustment[];   // non-cancelled orders, newest first
  customers: CustomerReport;
}
```

- **`items.shisha`** ranks each distinct shisha (single flavor or combination) by `comboKey`.
- **`PriceAdjustment`:**

  ```ts
  { orderId; orderNumber; businessDate; itemName; quantity; basePrice; unitPrice; difference; status }
  ```

  `difference = (unitPrice - basePrice) * quantity`, negative for reductions.
- **`CustomerReport`:**

  ```ts
  {
    totalRegistered: number;   // customers created on or before range.to
    newInPeriod: number;       // customers created within the range
    repeatInPeriod: number;    // visited in range AND have 2+ visits in total
    visitsInPeriod: number;    // completed orders with a customer, in range
    frequent: (CustomerWithStats & { periodVisits: number })[];  // top 12 by periodVisits, then total visits
  }
  ```

- The Overview tab also calls this endpoint for the **previous period of equal length** to show "vs previous period", so two calls per view.

### 12.3 Daily closing report

`GET /reports/closing?businessDate=2026-12-19` → **200** `ClosingReport`

```ts
{
  businessDate: string;
  startsAt: string;        // ISO UTC, business-day start (e.g. 2026-12-18T23:00:00Z for 04:00 PKT)
  endsAt: string;          // one second before the next start
  totals: Totals;
  quantities: { food: number; beverage: number; shisha: number };  // completed orders
  items: { food: RankedEntry[]; beverage: RankedEntry[]; shisha: RankedEntry[] };
  flavors: RankedEntry[];
  combos: RankedEntry[];
  adjustments: PriceAdjustment[];
  runningOrders: Order[];  // running orders with this businessDate (the UI warns about them)
}
```

There is no manual "close day" action. The report is always available and reflects live data, and the cutoff never closes tickets automatically.

---

## 13. Exports

The PRD's 10 exports (CSV and XLSX) are **generated in the browser** from the endpoints above, so **no export endpoints are needed**.

| Export | Source |
| --- | --- |
| Daily sales summary | `/reports/range` |
| Monthly revenue | `/reports/range` |
| Order history | `/orders` with range |
| Cancelled orders | `/orders?status=cancelled` with range |
| Item sales | `/reports/range` |
| Shisha flavors and combinations | `/reports/range` |
| Payment methods | `/reports/range` |
| Price adjustments | `/reports/range` |
| Customer frequency | `/reports/range` + `/customers` |
| Audit log | `/audit?limit=100000` with the current filters |
| Daily closing | `/reports/closing` |

**Requirement:** `/audit` and `/orders` must handle large ranges (a full year) without timing out. If that is not realistic, propose server-side export endpoints and we will switch to them.

---

## 14. Endpoint summary

| Method | Path | Auth | Returns |
| --- | --- | --- | --- |
| POST | `/auth/login` | public | `AuthSession` |
| POST | `/auth/logout` | yes | 204 |
| GET | `/auth/me` | yes | `Staff` |
| POST | `/auth/change-password` | yes | 204 |
| GET | `/staff` | yes | `Staff[]` |
| POST | `/staff` | yes | `Staff` |
| PATCH | `/staff/:id` | yes | `Staff` |
| POST | `/staff/:id/reset-password` | yes | 204 |
| GET | `/settings` | yes | `Settings` |
| PATCH | `/settings` | yes | `Settings` |
| GET | `/menu/categories` | yes | `MenuCategory[]` |
| GET | `/menu/items` | yes | `MenuItem[]` |
| POST | `/menu/items` | yes | `MenuItem` |
| PATCH | `/menu/items/:id` | yes | `MenuItem` |
| GET | `/customers` | yes | `CustomerWithStats[]` |
| POST | `/customers` | yes | `Customer` |
| PATCH | `/customers/:id` | yes | `Customer` |
| GET | `/orders` | yes | `Order[]` |
| GET | `/orders/:id` | yes | `Order` |
| POST | `/orders` | yes | `Order` |
| POST | `/orders/:id/items` | yes | `Order` |
| PATCH | `/orders/:id/items/:lineId` | yes | `Order` |
| DELETE | `/orders/:id/items/:lineId` | yes | `Order` |
| POST | `/orders/:id/checkout` | yes | `Order` |
| POST | `/orders/:id/cancel` | yes | `Order` |
| GET | `/audit` | yes | `{ items, total }` |
| GET | `/reports/dashboard` | yes | `DashboardData` |
| GET | `/reports/range` | yes | `RangeReport` |
| GET | `/reports/closing` | yes | `ClosingReport` |

29 endpoints.

---

## 15. Open points for the backend team

Please confirm or push back on these before implementation:

1. **Token vs cookie.** The frontend uses a bearer token in storage. If you'd rather issue an httpOnly cookie, say so; the change is confined to `http-adapter.ts` and `auth-token.ts`.
2. **Idempotency.** On a busy till, a double tap or a retry over a flaky connection could create an order twice or record a payment twice. We suggest supporting an `Idempotency-Key` header on `POST /orders`, `POST /orders/:id/items` and `POST /orders/:id/checkout`. The frontend will send it once you confirm.
3. **Order number format.** We assume a global sequential integer. Tell us if you prefer a per-day reset.
4. **Pagination for `/orders`.** Unpaged today; fine for a single venue. Propose `limit`/`offset` if needed.
5. **Large exports.** See [13](#13-exports).
6. **Real-time updates.** The UI polls the dashboard every 60 seconds and refetches after each action. Server-sent events or websockets for multi-till sync are a possible later addition.
7. **Initial data.** Seed the three menu categories and an initial staff account (with a password the owner sets on first sign-in) through a migration or CLI; there is no public sign-up.
