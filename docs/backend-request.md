# Backend requests

**For:** backend team · **Updated:** 25 December 2026

| # | Change | Status |
| --- | --- | --- |
| 10 | Total amount spent per customer | **Open**, below |
| 6 | Service charge on orders, editable while running | Implemented (`API_DOCS.md` §10) |
| 7 | Table areas in settings | Implemented (`API_DOCS.md` §7) |
| 8 | Delete a menu item | Implemented (`API_DOCS.md` §8) |
| 9 | No duplicate menu items | Implemented (`API_DOCS.md` §8) |
| 5 | PDF exports: KPI cards of uneven height, Shisha card missing, table text misaligned | Implemented (`API_DOCS.md` §13) |
| 4 | Fix the seeded menu sections: most are a dish description, not a section | Implemented (migration `0007_fix_menu_sections.sql`) |
| 3 | Dashboard hourly chart: revenue by the hour it was **paid**, plus `paidOrders` per hour | Implemented (`API_DOCS.md` §12) |
| 1 | `MenuItem.section`: menu sections for food and drinks | Implemented (`API_DOCS.md` §8) |
| 2 | `DashboardData.popular.shisha`: every shisha by its flavors | Implemented (`API_DOCS.md` §12) |

The earlier requests (`backend-change-request.md`, shisha priced by type, and `backend-change-request-order-details.md`, order customer/table and discard) are implemented too. Thank you.

---

## 10. Total spent per customer (open)

The Customers page has a "Total spent" column.

```ts
interface Customer {
  // ...as today
  totalSpent: number;  // whole rupees, >= 0; 0 for a customer with no completed order
}
```

- The sum of `total` (service charge included) over the customer's **completed and paid** orders, all time: the same orders as `visits`. Running and cancelled orders don't count.
- Return it wherever a `Customer` is returned: `GET`, `POST` and `PATCH /customers`, and `customers.frequent` in `GET /reports/range`, which builds its own object in `app/routers/reports.py`.
- `visits` is a cached column raised at checkout (`UPDATE customers SET visits = visits + 1` in `app/routers/orders.py`). A `total_spent` column can be raised in the same statement by the order's total. Use `bigint`.
- **Migration:** fill it for existing customers from their completed, paid orders.
- **Export:** add a "Total spent" column to `GET /exports/customers`, after the all-time visits.

Until this ships the column shows a dash on the live system.

---

## 6. Service charge on orders (implemented)

Every order gets a service charge, based on its subtotal (items only):

| Subtotal | Charge |
| --- | --- |
| 0, or no items | 0 |
| 1 to 4,999 | Rs 100 |
| 5,000 to 9,999 | Rs 200 |
| 10,000 and above | Rs 300 |

Staff can change or remove it on a **running** order, like an item price.

**`Order` gets two fields, and `total` changes meaning:**

```ts
subtotal: number;              // items only, as today
serviceCharge: number;         // whole rupees, >= 0
serviceChargeEdited: boolean;  // true once staff set it; false while it follows the table above
total: number;                 // subtotal + serviceCharge
```

**`PATCH /orders/:id` accepts `serviceCharge`:**

```json
{ "serviceCharge": 150 }
{ "serviceCharge": 0 }
{ "serviceCharge": null }
```

- A number sets it (`0` removes it) and sets `serviceChargeEdited: true`. From then on it stays the same when items change.
- `null` goes back to the table above and sets `serviceChargeEdited: false`.
- Left out: no change. The customer and table rules only apply when those fields are sent.
- Returns **200** `Order`. Not running: **409** `ORDER_CLOSED`, as today. Negative or not a whole number: **422** `Service charge must be a whole number, 0 or more`.

**Everywhere else:**

- Recalculate the charge whenever the subtotal changes and it isn't edited. The recalculation in `app/routers/orders.py` (`SET subtotal = s.total, total = s.total`) is the place.
- Checkout uses the new `total`: the "short" check, `payments[].amount` and the audit amount.
- Audit event `order.service_charge_changed` when the amount changes through `PATCH`: `prev` and `next` are the amounts (`"200"` to `"0"`). Automatic changes don't need an event.
- Reports: `revenue`, `cash`, `online`, `series`, `hourly` and `averageOrderValue` include it, because it is money collected. Item sales don't.
- Add `serviceCharges: number` to `Totals`: the sum over completed, paid orders. Without it, item sales no longer add up to revenue.
- Exports: show service charges in the `summary` and `closing` KPIs, and as a column in `orders`.
- **Migration:** existing completed and cancelled orders get `serviceCharge: 0` and keep their totals. Existing running orders get the usual charge.

---

## 7. Table areas in settings (implemented)

Tables are grouped by area, and staff can edit the areas and tables in Settings.

```ts
interface TableArea { id: string; name: string; tables: string[] }
// Settings gets:
tableAreas: TableArea[];
```

- `GET /settings` returns it. `PATCH /settings` accepts `tableAreas` and replaces the whole list, keeping the order of areas and tables as sent.
- `id` is made by the frontend. Store it as is (string, up to 40 characters, unique in the list).
- Trim names and collapse inner spaces. Rules, all **422**:
  - at least one area, and every area has a name (up to 40 characters)
  - area names are unique, ignoring case
  - a table name is used once **within its area**, ignoring case. Every area can have a table 1
  - area name + space + table name is at most 20 characters (the limit of `tableNumber`)
  - an area may have no tables
- Writes `settings.updated`, with `prev` and `next` like `"Main Hall: 14 tables, Inside: 12 tables, Outside: 6 tables"`.
- **Orders store the area with the table:** the app sends `tableNumber: "Inside 5"`, because "5" alone could be in any area. The field, its limit and its validation don't change. Renaming an area doesn't change existing orders.
- **Labels:** the backend writes `Table {tableNumber}` in audit details (`_who` in `app/routers/orders.py`) and exports (`_order_label` in `app/exports/builders.py`), which would read "Table Inside 5". Add "Table " only when the value is a plain number (`^\d\S*$`): `"5"` gives `Table 5`, `"Inside 5"` gives `Inside 5`.
- **Search:** `GET /orders?search=` should find `"Inside 5"` with `inside 5`, `table 5` and `t5`.
- `tableNumber` on orders stays free text and is **not** checked against this list. Staff can still type another table, and removing a table doesn't affect orders that use it.

**Starting value (migration):**

| `id` | `name` | `tables` |
| --- | --- | --- |
| `main` | Main Hall | `"1"` to `"14"` |
| `inside` | Inside | `"1"` to `"12"` |
| `outside` | Outside | `"1"` to `"6"` |

---

## 8. Delete a menu item (implemented)

`DELETE /menu/items/:id`, for food, drinks and shisha flavors. No body. Returns **204**.

- `order_items.menu_item_id` references `menu_items`, so this needs a soft delete (for example `deleted_at`), not a row delete.
- A deleted item is gone from `GET /menu/items`. `PATCH`, `DELETE` and adding it to an order all give **404** `Menu item not found`.
- For shisha, a deleted flavor in `flavorIds` gives the existing **422** `Choose at least one valid flavor`.
- Past orders, running orders that already have it, and reports don't change. Lines on running orders can still have their quantity and price edited.
- Writes `menu.deleted` (`entity: "menu_item"`, `entityLabel`: the item name).
- Its name can be used again (see request 9).
- The seed migration uses `ON CONFLICT DO NOTHING` on fixed ids, so a soft-deleted seeded item won't come back.

---

## 9. No duplicate menu items (implemented)

`POST` and `PATCH /menu/items` should refuse a name that is already used.

- Compare names trimmed, with inner spaces collapsed, ignoring case.
- Food and drinks: unique within the category.
- Shisha flavors: unique within the type. "Mint" can be both Normal and Premium, but not Normal twice.
- Ignore deleted items. Unavailable items count.
- On `PATCH`, check only when `name`, `categoryId` or `shishaTier` changes, and leave out the item itself.
- **409**, code `MENU_ITEM_EXISTS`, with `fields.name`. Messages: `"Club Sandwich" is already on the menu`, and for flavors `"Mint" is already a Normal flavor`.
- A unique index on (`category_id`, `shisha_tier`, normalised name) where not deleted also covers two tills adding the same item at once. `shisha_tier` is null for food and drinks, so use `coalesce(shisha_tier, '')`. The 189 seeded items have no duplicates, but check for items added since then before creating the index.

The app already checks this against the menu it has loaded. The server check covers changes made at the same time on another device.

---

## 5. PDF exports: card and table alignment (implemented)

Seen in `frosty-terrace_item-sales_2026-12-14_to_2026-12-20.pdf` (Item sales, 14 to 20 December). All three are in `app/exports/`.

### 5a. KPI cards have different heights

"Item sales" and "Items sold" are shorter than "Food" and "Drinks and beverages", so the row of cards looks ragged. Cause, in `PdfDoc.kpis` (`pdf.py`): a card without a note gets `Paragraph(" ")` as its third row, and ReportLab gives a blank paragraph no height.

**Fix:** give every card the same height. Either pass a non-breaking space for an empty note (`Paragraph(safe(k.note) if k.note else "&nbsp;", …)`), or set `rowHeights` on each tile (label, value, note) so all tiles in a row match. The grid's `VALIGN TOP` can stay.

### 5b. The Shisha card is missing

Item sales shows cards for Food and Drinks but not Shisha, although 6 of the 19 items sold were shishas (Rs 11,600). Cause, in `builders.py` (item sales): `for cat, rows in cats[:2]` keeps only the first two categories.

**Fix:** one card per category that sold anything (Food, Drinks and beverages, Shisha), after "Item sales" and "Items sold". That makes five cards; please lay out five in one row (`per_row = min(5, len(kpis))`, or wrap cleanly to a second row of the same tile width) rather than four and a lone fifth.

### 5c. Table rows: text in different columns sits at different heights

In the Item sales table, the "Item" text in each row sits about 2 pt lower than the "Category" text (for example "Food" vs "Chef Special Pizza (10")"), so rows look uneven. Cause, in `PdfDoc.table`: some body cells are plain strings (styled by the table's `FONTNAME`/`FONTSIZE`) and others are `Paragraph`s with `leading=10`. With `VALIGN MIDDLE`, the two are placed differently.

**Fix:** render every body cell the same way, as a `Paragraph` with the same style and leading (right-aligned for numeric columns), so text in all columns shares one baseline. This affects every exported table, not just Item sales.

**Test:** export Item sales for a period with food, drinks and shisha. All cards in a row are the same height, there is a Shisha card, and in each table row every column's text sits on one line.

---

## 4. Fix the seeded menu sections (implemented)

**What's wrong.** Migration `0006_menu_sections.sql` set each item's `section` to the text before the first comma of its `description`. That is a section only for the Breakfast items. For almost everything else the description is about the dish, so the Menu page and the order screen show dozens of one-item "sections" such as `3 pieces fried fish with cocktail and ta` (cut at 40 characters), `4 each: chicken boti` and `Boneless beef with fresh green chilli`, and the real sections (Pizza, Steaks, Burgers…) are missing. My earlier request suggested this rule; that was wrong, sorry.

**Fix.** The printed sections are the `# ---- Pizza`-style headings in `scripts/gen_menu_migration.py`. Every one of the 189 seeded items maps to one of 18 sections:

| Section | Items |
| --- | --- |
| Breakfast | 6 |
| Soups | 3 |
| Starters | 15 |
| Fish | 2 |
| Burgers | 11 |
| Sandwiches | 6 |
| Chinese | 7 |
| Pasta | 5 |
| Desi | 10 |
| Desi BBQ | 12 |
| Rice | 3 |
| Sides | 8 |
| Steaks | 22 |
| Pizza | 57 |
| Drinks | 7 |
| Mocktails | 5 |
| Shakes | 6 |
| Hot drinks | 4 |

Three headings are tidied to read as menu sections: "Soup" → **Soups**, "Sandwich" → **Sandwiches**, "Side order" → **Sides**. Change them back if the printed wording is preferred.

A new migration, ready to use (item ids generated with the script's own `slug()`):

```sql
-- 0007_fix_menu_sections.sql
-- 0006 copied the text before the first comma of each description, which is
-- only a section for Breakfast items; for the rest it is the dish description
-- ("3 pieces fried fish with cocktail and ta..."). Set the printed menu's
-- sections by item id instead (the "# ---- Section" headings in
-- scripts/gen_menu_migration.py).
--
-- Only touches seeded items whose section is still what 0006 wrote, so a
-- section staff have since changed in the app is kept.
UPDATE menu_items AS m
SET section = v.section, updated_at = now()
FROM (VALUES
    ('itm_cheese_omelette', 'Breakfast'),
    ('itm_mushroom_omelette', 'Breakfast'),
    ('itm_pakistani_omelette', 'Breakfast'),
    ('itm_mushroom_toast', 'Breakfast'),
    ('itm_french_toast', 'Breakfast'),
    ('itm_egg_sandwich', 'Breakfast'),
    ('itm_chicken_corn_soup', 'Soups'),
    ('itm_hot_and_sour_soup', 'Soups'),
    ('itm_cream_of_mushroom_soup', 'Soups'),
    ('itm_chicken_nachos', 'Starters'),
    ('itm_stuffed_chicken_strips', 'Starters'),
    ('itm_chicken_quesadillas', 'Starters'),
    ('itm_buffalo_wings', 'Starters'),
    ('itm_sriracha_honey_wings', 'Starters'),
    ('itm_fries', 'Starters'),
    ('itm_large_fries', 'Starters'),
    ('itm_loaded_fries_regular', 'Starters'),
    ('itm_loaded_fries_large', 'Starters'),
    ('itm_cheese_fries_regular', 'Starters'),
    ('itm_cheese_fries_large', 'Starters'),
    ('itm_baked_cheesy_fries', 'Starters'),
    ('itm_garlic_bread', 'Starters'),
    ('itm_cheesy_garlic_bread', 'Starters'),
    ('itm_calzone', 'Starters'),
    ('itm_fish_and_chips', 'Fish'),
    ('itm_grilled_fish_steak', 'Fish'),
    ('itm_charcoal_burger', 'Burgers'),
    ('itm_stuffed_burger', 'Burgers'),
    ('itm_ranch_burger', 'Burgers'),
    ('itm_frosty_special_burger', 'Burgers'),
    ('itm_double_decker_burger_chicken', 'Burgers'),
    ('itm_double_decker_burger_beef', 'Burgers'),
    ('itm_crispo_burger', 'Burgers'),
    ('itm_mushroom_burger', 'Burgers'),
    ('itm_crispy_fish_burger', 'Burgers'),
    ('itm_grilled_fish_burger', 'Burgers'),
    ('itm_beef_burger', 'Burgers'),
    ('itm_club_sandwich', 'Sandwiches'),
    ('itm_mushroom_sandwich', 'Sandwiches'),
    ('itm_grilled_chicken_cheese_sandwich', 'Sandwiches'),
    ('itm_salsa_cheese_sandwich', 'Sandwiches'),
    ('itm_bbq_sandwich', 'Sandwiches'),
    ('itm_crispo_sandwich', 'Sandwiches'),
    ('itm_chicken_chilli_dry', 'Chinese'),
    ('itm_chicken_shashlik', 'Chinese'),
    ('itm_chicken_szechuan', 'Chinese'),
    ('itm_chicken_stir_fry', 'Chinese'),
    ('itm_chicken_chowmein', 'Chinese'),
    ('itm_beef_chilli_dry', 'Chinese'),
    ('itm_kung_pao_chicken', 'Chinese'),
    ('itm_fettuccine_alfredo', 'Pasta'),
    ('itm_spicy_fettuccine', 'Pasta'),
    ('itm_penne_arrabbiata', 'Pasta'),
    ('itm_macaroni_chicken_and_cheese', 'Pasta'),
    ('itm_chicken_supreme_pasta', 'Pasta'),
    ('itm_chicken_karahi_half', 'Desi'),
    ('itm_chicken_karahi_full', 'Desi'),
    ('itm_chicken_boneless_half', 'Desi'),
    ('itm_chicken_boneless_full', 'Desi'),
    ('itm_white_handi_half', 'Desi'),
    ('itm_white_handi_full', 'Desi'),
    ('itm_chicken_hara_masala_half', 'Desi'),
    ('itm_chicken_hara_masala_full', 'Desi'),
    ('itm_achari_handi_half', 'Desi'),
    ('itm_achari_handi_full', 'Desi'),
    ('itm_fish_haryali_tikka', 'Desi BBQ'),
    ('itm_fish_tikka', 'Desi BBQ'),
    ('itm_chicken_malai_boti', 'Desi BBQ'),
    ('itm_green_boti', 'Desi BBQ'),
    ('itm_chicken_tikka_boti', 'Desi BBQ'),
    ('itm_chicken_kastoori_boti', 'Desi BBQ'),
    ('itm_chicken_gola_kabab', 'Desi BBQ'),
    ('itm_chicken_seekh_kabab', 'Desi BBQ'),
    ('itm_chicken_reshmi_kabab', 'Desi BBQ'),
    ('itm_chicken_cheese_kabab', 'Desi BBQ'),
    ('itm_chicken_kastoori_kabab', 'Desi BBQ'),
    ('itm_bbq_platter', 'Desi BBQ'),
    ('itm_chicken_fried_rice', 'Rice'),
    ('itm_egg_fried_rice', 'Rice'),
    ('itm_vegetable_fried_rice', 'Rice'),
    ('itm_naan', 'Sides'),
    ('itm_roti', 'Sides'),
    ('itm_salad', 'Sides'),
    ('itm_buffalo_sauce', 'Sides'),
    ('itm_honey_mustard_sauce', 'Sides'),
    ('itm_garlic_sauce', 'Sides'),
    ('itm_raita', 'Sides'),
    ('itm_coleslaw', 'Sides'),
    ('itm_tarragon_steak_chicken', 'Steaks'),
    ('itm_tarragon_steak_beef', 'Steaks'),
    ('itm_moroccan_steak_chicken', 'Steaks'),
    ('itm_moroccan_steak_beef', 'Steaks'),
    ('itm_mexican_steak_chicken', 'Steaks'),
    ('itm_mexican_steak_beef', 'Steaks'),
    ('itm_pepper_steak_chicken', 'Steaks'),
    ('itm_pepper_steak_beef', 'Steaks'),
    ('itm_mushroom_steak_chicken', 'Steaks'),
    ('itm_mushroom_steak_beef', 'Steaks'),
    ('itm_bbq_steak_chicken', 'Steaks'),
    ('itm_bbq_steak_beef', 'Steaks'),
    ('itm_jalapeno_steak_chicken', 'Steaks'),
    ('itm_jalapeno_steak_beef', 'Steaks'),
    ('itm_american_steak_chicken', 'Steaks'),
    ('itm_american_steak_beef', 'Steaks'),
    ('itm_frosty_special_steak_chicken', 'Steaks'),
    ('itm_frosty_special_steak_beef', 'Steaks'),
    ('itm_twin_steak_chicken', 'Steaks'),
    ('itm_twin_steak_beef', 'Steaks'),
    ('itm_chicken_supreme_steak', 'Steaks'),
    ('itm_stuffed_chicken_steak', 'Steaks'),
    ('itm_crown_crust_pizza_10in', 'Pizza'),
    ('itm_crown_crust_pizza_12in', 'Pizza'),
    ('itm_stuffed_crust_pizza_10in', 'Pizza'),
    ('itm_stuffed_crust_pizza_12in', 'Pizza'),
    ('itm_margherita_pizza_7in', 'Pizza'),
    ('itm_margherita_pizza_10in', 'Pizza'),
    ('itm_margherita_pizza_12in', 'Pizza'),
    ('itm_vegetarian_pizza_7in', 'Pizza'),
    ('itm_vegetarian_pizza_10in', 'Pizza'),
    ('itm_vegetarian_pizza_12in', 'Pizza'),
    ('itm_frosty_special_pizza_7in', 'Pizza'),
    ('itm_frosty_special_pizza_10in', 'Pizza'),
    ('itm_frosty_special_pizza_12in', 'Pizza'),
    ('itm_pepperoni_pizza_7in', 'Pizza'),
    ('itm_pepperoni_pizza_10in', 'Pizza'),
    ('itm_pepperoni_pizza_12in', 'Pizza'),
    ('itm_sausage_pizza_7in', 'Pizza'),
    ('itm_sausage_pizza_10in', 'Pizza'),
    ('itm_sausage_pizza_12in', 'Pizza'),
    ('itm_chicken_tikka_pizza_7in', 'Pizza'),
    ('itm_chicken_tikka_pizza_10in', 'Pizza'),
    ('itm_chicken_tikka_pizza_12in', 'Pizza'),
    ('itm_bbq_pizza_7in', 'Pizza'),
    ('itm_bbq_pizza_10in', 'Pizza'),
    ('itm_bbq_pizza_12in', 'Pizza'),
    ('itm_fajita_pizza_7in', 'Pizza'),
    ('itm_fajita_pizza_10in', 'Pizza'),
    ('itm_fajita_pizza_12in', 'Pizza'),
    ('itm_chicken_supreme_pizza_7in', 'Pizza'),
    ('itm_chicken_supreme_pizza_10in', 'Pizza'),
    ('itm_chicken_supreme_pizza_12in', 'Pizza'),
    ('itm_super_supreme_pizza_7in', 'Pizza'),
    ('itm_super_supreme_pizza_10in', 'Pizza'),
    ('itm_super_supreme_pizza_12in', 'Pizza'),
    ('itm_ranch_pizza_7in', 'Pizza'),
    ('itm_ranch_pizza_10in', 'Pizza'),
    ('itm_ranch_pizza_12in', 'Pizza'),
    ('itm_malai_boti_pizza_7in', 'Pizza'),
    ('itm_malai_boti_pizza_10in', 'Pizza'),
    ('itm_malai_boti_pizza_12in', 'Pizza'),
    ('itm_chef_special_pizza_10in', 'Pizza'),
    ('itm_chef_special_pizza_12in', 'Pizza'),
    ('itm_own_choice_pizza_7in', 'Pizza'),
    ('itm_own_choice_pizza_10in', 'Pizza'),
    ('itm_own_choice_pizza_12in', 'Pizza'),
    ('itm_sweet_pizza_7in', 'Pizza'),
    ('itm_sweet_pizza_10in', 'Pizza'),
    ('itm_sweet_pizza_12in', 'Pizza'),
    ('itm_extra_cheese_7in', 'Pizza'),
    ('itm_extra_cheese_10in', 'Pizza'),
    ('itm_extra_cheese_12in', 'Pizza'),
    ('itm_extra_meat_7in', 'Pizza'),
    ('itm_extra_meat_10in', 'Pizza'),
    ('itm_extra_meat_12in', 'Pizza'),
    ('itm_extra_veggies_7in', 'Pizza'),
    ('itm_extra_veggies_10in', 'Pizza'),
    ('itm_extra_veggies_12in', 'Pizza'),
    ('itm_coke', 'Drinks'),
    ('itm_sprite', 'Drinks'),
    ('itm_fanta', 'Drinks'),
    ('itm_mountain_dew', 'Drinks'),
    ('itm_sting', 'Drinks'),
    ('itm_red_bull', 'Drinks'),
    ('itm_water', 'Drinks'),
    ('itm_margarita_mocktail', 'Mocktails'),
    ('itm_lemonade', 'Mocktails'),
    ('itm_fuzzy_lemonade', 'Mocktails'),
    ('itm_pink_lady', 'Mocktails'),
    ('itm_wake_up_call', 'Mocktails'),
    ('itm_strawberry_shake', 'Shakes'),
    ('itm_snickers_shake', 'Shakes'),
    ('itm_bounty_shake', 'Shakes'),
    ('itm_mars_shake', 'Shakes'),
    ('itm_oreo_shake', 'Shakes'),
    ('itm_kitkat_shake', 'Shakes'),
    ('itm_desi_tea', 'Hot drinks'),
    ('itm_cardamom_tea', 'Hot drinks'),
    ('itm_karak_tea', 'Hot drinks'),
    ('itm_green_tea', 'Hot drinks')
) AS v(id, section)
WHERE m.id = v.id
  AND m.category_id <> 'shisha'
  AND m.section IS NOT DISTINCT FROM nullif(left(btrim(regexp_replace(split_part(m.description, ',', 1), '\s+', ' ', 'g')), 40), '');
```

- It only rewrites a section that still equals what 0006 derived, so any section staff edited in the app since is kept.
- Items added in the app after seeding are not touched.
- Please also make the generator emit `section` for new databases (for example pass the heading into `add()`), so 0002 + 0006 + 0007 and a fresh seed agree.

**Frontend:** nothing to change; sections come from `GET /menu/items`. Long section names are cut off in the chips with the full name on hover, and the chip row now shows arrows and faded edges when it scrolls.

**Test:** after migrating, `GET /menu/items` has exactly 18 distinct sections across food and drinks; `itm_fish_and_chips` → `Fish`, `itm_bbq_platter` → `Desi BBQ`; a seeded item whose section was edited before the migration keeps the edited value.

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
