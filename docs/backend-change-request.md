# Backend change request: shisha priced by type

**For:** backend team · **Against:** `API_DOCS.md` v1 · **Frontend status:** built and tested on dummy data, waiting for these endpoints

## Summary

The restaurant prices shisha by **type**, not by flavor:

- There are two types: **Normal** and **Premium**.
- Each type has **one price**. For example, every Normal shisha costs Rs 2,000 and every Premium shisha costs Rs 2,400, whatever the flavors.
- Staff can change each type's price from the Menu page.
- Each flavor belongs to exactly one type. Flavors have **no price of their own**.
- One shisha can mix **1 to 3 flavors**, and they must **all be the same type**. Two Normal flavors and one Premium flavor in the same shisha is not allowed.
- Staff can still change the price of a shisha on an order, the same way as any other item.

Today the API gives each flavor its own price and prices a mixed shisha at the highest flavor price. That rule is replaced.

What changes, in short:

| # | Change | Type |
| --- | --- | --- |
| 1 | New resource: shisha types, with `GET` and `PATCH` | New endpoints |
| 2 | Menu items get `shishaTier`; flavors no longer have their own price | Field and rule change |
| 3 | Adding a shisha to an order: 1 to 3 flavors of one type, priced from the type | Rule change |
| 4 | Order lines get `shishaTier` | New field |
| 5 | Audit log entries for type price changes | New entity value |
| 6 | Small fixes in `API_DOCS.md` | Docs |

Nothing else changes. Reports, payments, customers, staff and auth stay as they are.

---

## 1. New resource: shisha types

```ts
type ShishaTierId = "normal" | "premium";

interface ShishaTier {
  id: ShishaTierId;
  name: string;       // "Normal", "Premium"
  price: number;      // integer PKR, > 0: the price of one shisha of this type
  updatedAt: string;  // ISO UTC
}
```

The two rows are fixed: they are created when the database is set up and are never added or deleted through the API. The frontend shows whatever this endpoint returns, in the order returned. Return Normal first.

**Initial data:** `normal` "Normal" Rs 2,000 and `premium` "Premium" Rs 2,400. The restaurant will correct the prices from the app.

### `GET /menu/shisha-tiers`

**200** returns `ShishaTier[]`, Normal first.

### `PATCH /menu/shisha-tiers/:id`

```json
{ "price": 2100 }
{ "name": "Premium" }
```

Both fields are optional. Returns **200** with the updated `ShishaTier`.

| Case | Status | `message` |
| --- | --- | --- |
| Unknown id | 404 | `Shisha type not found` |
| `price` not a whole number above 0 | 422 | `Price must be greater than zero` |
| `name` empty after trimming | 422 | `Name is required` |

Rules:

- A new price affects **shishas added from now on** only. Lines already on orders keep the price they were added at, like menu price changes today.
- Write an audit event (see [section 5](#5-audit-log)).
- Return 200 with no audit event if nothing actually changed.

---

## 2. Menu items

Add one field to `MenuItem`:

```ts
interface MenuItem {
  // ...existing fields
  shishaTier: ShishaTierId | null;  // shisha flavors: "normal" or "premium"; food and drinks: null
}
```

### Rules for shisha flavors (`categoryId: "shisha"`)

- **`shishaTier` is required.** It is part of `POST /menu/items` and can be changed with `PATCH /menu/items/:id`.
  - Missing on create, or `null` on update: **422** `Choose Normal or Premium for this flavor`.
  - Not `"normal"` or `"premium"`: **422** `Choose Normal or Premium for this flavor`.
- **`basePrice` is ignored on create and update** for flavors. Do not reject it: the frontend sends `0`.
- **`basePrice` in responses** for a flavor is the **current price of its type**. It is read-only and derived, not stored per flavor. When the Premium price changes, every Premium flavor's `basePrice` in `GET /menu/items` changes with it.
- `updatedAt` of a flavor does **not** change when its type's price changes.

### Rules for food and drinks

No change. `shishaTier` is always `null`, and sending a value is ignored.

### Category name

Rename the `shisha` category from "Shisha Flavors" to **"Shisha"**. The `id` stays `"shisha"`.

### Migration

The production shisha category is empty today, so no data needs converting. If any flavors exist when this ships, set them to `normal`.

---

## 3. Adding a shisha to an order

### `POST /orders/:id/items` with `kind: "shisha"`

```json
{ "kind": "shisha", "flavorIds": ["itm_mint", "itm_paan"], "quantity": 1 }
{ "kind": "shisha", "flavorIds": ["itm_kiwi", "itm_mango_ice", "itm_peach"], "quantity": 2, "unitPrice": 2200 }
```

Changes from today:

| | Before | Now |
| --- | --- | --- |
| Number of flavors | 1 or more | **1 to 3** (after removing duplicate ids) |
| Mixed types | not a concept | **Not allowed**: all flavors must have the same `shishaTier` |
| `unitPrice` | required | **optional**: defaults to the type's current price |
| Line `basePrice` | highest flavor price | **the type's price** when the line is added (a snapshot) |
| Consolidation key | flavor combination + `unitPrice` | flavor combination + **type** + `unitPrice` |
| Unavailable flavor | not checked | **checked**, like menu items |

Validation, in this order:

| Case | Status | `message` |
| --- | --- | --- |
| Order is not running | 409 | `Order #2186 is completed and can no longer change` (as today) |
| No ids, or an id that is not a shisha flavor | 422 | `Choose at least one valid flavor` |
| A flavor is unavailable | 422 | `Kiwi is marked unavailable` |
| More than 3 flavors | 422 | `A shisha can have up to 3 flavors` |
| Flavors of different types | 422 | `All flavors in one shisha must be the same type: all Normal or all Premium` |
| `unitPrice` below 0 | 422 | `Price cannot be negative` |

`unitPrice: 0` is allowed (complimentary), the same as `PATCH /orders/:id/items/:lineId`.

Consolidation: if the order already has a shisha line with the **same flavor set** (in any order), the **same type** and the **same `unitPrice`**, increase that line's quantity. Otherwise create a new line. This is today's rule with the type added.

The line `name` is unchanged: flavor names A to Z joined with ` + `, for example `Mint + Paan`. The type is a separate field.

The `Idempotency-Key` behaviour is unchanged.

---

## 4. Order lines

Add one field to `OrderItem`:

```ts
interface OrderItem {
  // ...existing fields
  shishaTier: ShishaTierId | null;  // shisha lines: the type it was sold as (a snapshot); other lines: null
}
```

It is a snapshot, like `name` and `basePrice`. Later changes to a flavor's type or a type's price never change existing lines.

**Existing shisha lines** (if any exist in production) can be backfilled with `normal`.

`PATCH /orders/:id/items/:lineId` (quantity and price) and `DELETE` are unchanged. To undo a removal, the frontend re-adds the line with the same `flavorIds`, `quantity` and `unitPrice`, so the validation above applies to that too.

---

## 5. Audit log

Changing a type's price or name writes an event:

| Field | Value |
| --- | --- |
| `type` | `menu.updated` (existing type) |
| `entity` | **`shisha_tier`** (new value) |
| `entityId` | `"normal"` or `"premium"` |
| `entityLabel` | `"Premium shisha"` |
| `prev` / `next` | `"price: 2400"` → `"price: 2600"` (same `field: value` format as menu items, comma-separated if both fields change) |

Add `"shisha_tier"` to the `entity` union in the docs.

Shisha line events now name the type in their text:

| Event | Example |
| --- | --- |
| `item.added` | `next`: `"1 × Premium shisha: Mint + Paan"` |
| `item.quantity_changed`, `item.price_changed` | `details`: `"Premium shisha: Mint + Paan"` |
| `item.removed` | `prev`: `"2 × Premium shisha: Mint + Paan"` |
| `menu.created` for a flavor | `next`: `"Premium flavor"` (instead of a price) |

When a shisha is added at a price different from its type's price, keep writing the extra `item.price_changed` event, as today.

---

## 6. Reports

No changes are required.

- `items.shisha` and `combos` keep grouping by flavor combination. A combination always has one type, because flavors can't be mixed across types.
- `flavors` keeps splitting a shisha's line total evenly across its flavors.
- `adjustments` keeps comparing `unitPrice` with `basePrice`. For shisha, `basePrice` is now the type's price.

---

## 7. Docs fixes in `API_DOCS.md`

1. **Username rule:** sections 4 and 6 still say `/^[a-z0-9._-]{3,32}$/`. The code (`app/text.py`) uses `/^[a-z0-9._@+-]{3,64}$/` (a plain name or an email address). Please update both places and the example message.
2. Section 10, `POST /orders/:id/items`: replace the shisha rules with [section 3](#3-adding-a-shisha-to-an-order) of this document.
3. Section 8, Menu: add `shishaTier`, the shisha types endpoints, and the `basePrice` rule for flavors.
4. Section 14, endpoint summary: add the two new endpoints.

---

## Endpoint summary (new and changed)

| Method | Path | Change |
| --- | --- | --- |
| GET | `/menu/shisha-tiers` | **New**: returns `ShishaTier[]` |
| PATCH | `/menu/shisha-tiers/:id` | **New**: `{ name?, price? }` returns `ShishaTier` |
| GET | `/menu/items` | Adds `shishaTier`; for flavors, `basePrice` is the type price |
| POST | `/menu/items` | Takes `shishaTier` (required for shisha); ignores `basePrice` for shisha |
| PATCH | `/menu/items/:id` | Takes `shishaTier`; ignores `basePrice` for shisha |
| POST | `/orders/:id/items` | New shisha rules (1 to 3 flavors, one type, optional `unitPrice`) |
| (all order responses) | | `OrderItem.shishaTier` |

---

## Test cases

1. `GET /menu/shisha-tiers` returns Normal then Premium, with prices.
2. Set Premium to 2600. `GET /menu/items` shows 2600 as `basePrice` for every Premium flavor. An existing Premium line on a running order still shows its old price.
3. Create a shisha flavor without `shishaTier`: 422.
4. Add a shisha with Mint and Paan (both Normal), no `unitPrice`: one line, `basePrice` = `unitPrice` = Normal price, `shishaTier: "normal"`.
5. Add the same flavors again in reverse order: the same line's quantity goes to 2.
6. Add the same flavors at a different `unitPrice`: a new line, plus an `item.price_changed` event.
7. Add Mint and Kiwi (Normal and Premium): 422, mixed types.
8. Add four Normal flavors: 422, too many.
9. Add an unavailable flavor: 422.
10. Add `["itm_mint", "itm_mint"]`: treated as one flavor (Mint only).
11. Change a type's price: a `menu.updated` audit event with `entity: "shisha_tier"`.
