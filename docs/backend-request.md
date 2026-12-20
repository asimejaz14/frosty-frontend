# Backend requests

**For:** backend team · **Updated:** 20 December 2026

| # | Change | Status |
| --- | --- | --- |
| 3 | Dashboard hourly chart: revenue by the hour it was **paid**, plus `paidOrders` per hour | Implemented (`API_DOCS.md` §12) |
| 1 | `MenuItem.section`: menu sections for food and drinks | Implemented (`API_DOCS.md` §8) |
| 2 | `DashboardData.popular.shisha`: every shisha by its flavors | Implemented (`API_DOCS.md` §12) |

The earlier requests (`backend-change-request.md`, shisha priced by type, and `backend-change-request-order-details.md`, order customer/table and discard) are implemented too. Thank you.

---

## 3. Dashboard hourly chart: when the money came in (implemented)

**Why.** The dashboard's "Revenue by hour" chart puts a completed order's total in the hour the order was **created**, and `orders` counts every order created that hour. A table that sits from 7 PM and pays at 9 PM shows its money at 7 PM, and an hour with only running orders reads "Rs 0, 1 order", which staff found confusing. A till user reads this chart as "how much came in each hour".

**Change** in `GET /reports/dashboard`, `hourly[]` (`HourBucket`):

```ts
interface HourBucket {
  slot: number;
  hour: number;
  revenue: number;     // CHANGED: sum of totals of completed orders, by the hour of completed_at
  orders: number;      // unchanged: orders created in this hour, any status
  paidOrders: number;  // NEW: completed orders whose completed_at is in this hour (the ones revenue comes from)
}
```

- Scope stays the same: orders with this `business_date` (`dord`).
- Slot of `completed_at` is computed like today's slot of `created_at` (timezone, `day_start_hour`).
- An order paid **after** its business day ended (for example created at 03:50, paid at 04:10) goes in slot **23**, so the day's hourly revenue still adds up to `totals.revenue`.
- `sum(hourly[].revenue) == totals.revenue` and `sum(hourly[].paidOrders) == totals.completed`.

A sketch against `_DASHBOARD_SQL` in `app/routers/reports.py`: keep the `created_at` subquery for `orders`, and add a second grouped subquery on `completed_at` (`WHERE status = 'completed'`, slot `LEAST(23, …)` when `bdate(completed_at) > business_date`) for `revenue` and `paidOrders`.

**Frontend status:** done. The tooltip reads "Rs 5,690 collected / from 2 paid orders / 3 orders started", and the subtitle says money is shown by when it was paid. The fallback for older backends has been removed.

**Test:** an order created at 19:10 and paid at 21:30 for Rs 2,000 adds `orders: 1` to the 19:00 slot and `revenue: 2000, paidOrders: 1` to the 21:00 slot.

---

## 1. Menu sections

Staff asked for food and drinks to be split into sections, for example a Pizza section with only pizzas, so the menu is quicker to manage and to order from. The Menu page and the order screen now show section chips and headings.

```ts
interface MenuItem {
  // ...existing fields
  section: string | null;  // food and drinks: "Pizza", "Burgers and sandwiches", "Shakes"; shisha flavors: always null
}
```

### `GET /menu/items`

Return `section` on every item. `null` when an item has none (the frontend lists those under "Other").

### `POST /menu/items` and `PATCH /menu/items/:id`

Accept `section`:

- Trim it, and collapse inner whitespace like names. Empty after trimming means `null`.
- At most 40 characters, otherwise **422** `Section can be up to 40 characters`.
- Free text, not a fixed list: staff create a section by typing a new name. Store it as sent (after trimming). The frontend treats names that differ only in case ("pizza", "Pizza") as one section, so no case normalisation is needed.
- For shisha flavors (`categoryId: "shisha"`) `section` is ignored and stays `null`. Moving an item into `shisha` clears it.
- A change writes the usual `menu.updated` event: `"section: Pizza"` → `"section: Desserts"`.

### Seed / migration

The production menu already stores the printed section at the start of `description` (`"Breakfast"`, `"Desi BBQ, 6 pieces"`). Please copy it into `section` for existing food and drink items (the text before the first comma), so the menu is sectioned from day one. Descriptions can stay as they are.

No new endpoint is needed: the frontend builds the list of sections from `GET /menu/items`.

---

## 2. Dashboard: one shisha ranking

The dashboard's Shisha card used to switch between **Flavors** (each flavor counted separately) and **Combinations** (mixed shishas only). Staff found that confusing: most shishas are mixed, and a single flavor is just a shisha with one flavor. The card now shows **one list**: every shisha by the flavors it was ordered with, so "Mint" and "Mint + Paan" both appear.

```ts
interface DashboardData {
  popular: {
    food: RankedEntry[];
    beverage: RankedEntry[];
    flavors: RankedEntry[];
    combos: RankedEntry[];
    shisha: RankedEntry[];   // new
  };
  // ...
}
```

`popular.shisha`:

- Shisha lines grouped by `comboKey` (so single flavors are their own entry), the same grouping as `RangeReport.items.shisha` and `ClosingReport.items.shisha`.
- `label` is the line name (`"Mint + Paan"`, `"Mint"`), `quantity` the shishas sold, `sales` the line totals.
- Same scope as the other `popular` lists: running and completed orders on the business date, top 6, by quantity then sales.

`flavors` and `combos` can stay for now; the frontend no longer reads them on the dashboard. (The daily closing report already uses `items.shisha`, so it needs no change.)

---

## Test cases

1. `GET /menu/items`: every item has a `section` key; shisha flavors have `null`.
2. `POST /menu/items` with `{ categoryId: "food", section: "  Pizza  " }` stores `"Pizza"`.
3. `PATCH` with `{ section: "" }` clears it to `null` and writes `menu.updated`.
4. `PATCH` a flavor with `{ section: "Pizza" }`: 200, `section` stays `null`.
5. A 41-character section: 422.
6. After migration, an item whose description is `"Desi BBQ, 6 pieces"` has `section: "Desi BBQ"`.
7. Dashboard for a day with one Mint shisha and two Mint + Paan shishas: `popular.shisha` is `[{ label: "Mint + Paan", quantity: 2 }, { label: "Mint", quantity: 1 }]`.
