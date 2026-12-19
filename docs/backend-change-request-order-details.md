# Backend change request: set customer and table on the order page, discard empty orders

**For:** backend team · **Against:** `API_DOCS.md` v1 · **Frontend status:** built and tested on dummy data, waiting for these endpoints

## Summary

The new-order dialog is gone. **New order** now opens the order page straight away, and staff set the customer and the table on that page, at any time while the order is running. An order still needs **a customer or a table** (either one is enough).

The frontend saves an order only together with its first item (`POST /orders`, then `POST /orders/:id/items`), so a new order that is abandoned never reaches the server. Two things still need the backend:

| # | Change | Type |
| --- | --- | --- |
| 1 | `PATCH /orders/:id`: set or change the customer and table of a running order | New endpoint |
| 2 | `DELETE /orders/:id`: remove a running order that has no items, instead of keeping it as cancelled | New endpoint |
| 3 | Two audit event types: `order.updated`, `order.discarded` | New values |

Nothing else changes. `POST /orders` keeps its current rules.

---

## 1. `PATCH /orders/:id`

```json
{ "tableNumber": "7" }
{ "customerId": "cus_..." }
{ "newCustomerName": "Hira Malik" }
{ "customerId": null }
{ "tableNumber": null }
```

Each field is optional. A field left out keeps its current value. Returns **200** with the full updated `Order`.

| Field | Meaning |
| --- | --- |
| `customerId` | Link an existing customer. `null` removes the customer from the order. |
| `newCustomerName` | Create a new customer (no duplicate check, the same as `POST /orders`) and link it. Takes precedence over `customerId`. |
| `tableNumber` | Set the table. `null` or `""` (after trimming) removes it. |

Rules:

- Only **running** orders can change. Otherwise **409** `Order #2186 is completed and can no longer change` (the same message as other order changes).
- After the change the order must still have a customer or a table. Otherwise **422** `Enter a customer name or a table number`. Validate before creating a new customer, so a rejected call creates nothing.
- An unknown `customerId` gives **404** `Selected customer no longer exists`.
- `customerName` is the customer's current name, the same as on create.
- If nothing actually changed, return 200 and write no audit event.
- Lock the order as other order changes do.

Audit event:

| Field | Value |
| --- | --- |
| `type` | `order.updated` |
| `entity` | `order` |
| `entityLabel` | `#2186` |
| `prev` / `next` | The customer and table before and after, in the format of `order.created` details: `"Hira Malik, Table 7"`, `"Table 7"`, or `"None"` |

---

## 2. `DELETE /orders/:id`

No body. Returns **204**.

An order with no items was never really started, so it should not stay in history and reports as cancelled. This endpoint removes it.

- Allowed only for a **running** order with **no items** and **no payments**.
  - Not running: **409** `Order #2186 is completed and can no longer change`
  - Has items: **409** `Only an order with no items can be discarded. Cancel it instead`
  - Unknown id: **404** `Order not found`
- Afterwards the order is not returned by `GET /orders`, `GET /orders/:id` (404), or any report: totals, order counts, `runningOrders`, or customer visits. A soft delete (a `discardedAt` column filtered out everywhere) is fine, and is safer for the audit trail.
- Its order number is not reused. A gap in order numbers is expected.
- Write an audit event: `type: "order.discarded"`, `entity: "order"`, `entityId` the order id, `entityLabel` `#2186`, no `prev`/`next`/`details`. The order's earlier events (`order.created`, and any `item.added` / `item.removed`) stay as they are.

The frontend uses this when staff press **Cancel** on an order whose ticket is empty. `POST /orders/:id/cancel` is unchanged and is still used when the order has items.

---

## 3. Audit log

Add to `AuditEventType`:

| Type | `prev` / `next` / `details` |
| --- | --- |
| `order.updated` | `prev`/`next`: `"Hira Malik, Table 7"` → `"Table 9"` |
| `order.discarded` | none |

`GET /audit?type=order.updated` and `types=` must accept both.

---

## Endpoint summary (new)

| Method | Path | Auth | Returns |
| --- | --- | --- | --- |
| PATCH | `/orders/:id` | yes | `Order` |
| DELETE | `/orders/:id` | yes | 204 |

CORS already allows `PATCH` and `DELETE`.

---

## Test cases

1. Order with table 7 only: `PATCH { "newCustomerName": "Ali" }` gives the order a customer named Ali and writes `order.updated` from `"Table 7"` to `"Ali, Table 7"`.
2. The same order: `PATCH { "tableNumber": null }` leaves Ali with no table.
3. Then `PATCH { "customerId": null }`: 422, and the order is unchanged.
4. `PATCH { "newCustomerName": "X", "tableNumber": null }` on an order with only a table: OK, because a customer is added in the same call.
5. `PATCH` on a completed order: 409.
6. `PATCH { "tableNumber": "7" }` when it is already 7: 200, no audit event.
7. `DELETE` on a running order with no items: 204. The order is gone from `GET /orders`, `GET /orders/:id` gives 404, the dashboard's running count drops by one, and `order.discarded` is in the audit log.
8. `DELETE` on an order with one item: 409.
9. Add an item, remove it, then `DELETE`: 204.
10. `DELETE` on a cancelled or completed order: 409.
