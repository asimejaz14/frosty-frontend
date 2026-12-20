# Backend requests

**For:** backend team · **Updated:** 20 December 2026

| # | Change | Status |
| --- | --- | --- |
| 5 | PDF exports: KPI cards of uneven height, Shisha card missing, table text misaligned | Implemented (`API_DOCS.md` §13) |
| 4 | Fix the seeded menu sections: most are a dish description, not a section | Implemented (migration `0007_fix_menu_sections.sql`) |
| 3 | Dashboard hourly chart: revenue by the hour it was **paid**, plus `paidOrders` per hour | Implemented (`API_DOCS.md` §12) |
| 1 | `MenuItem.section`: menu sections for food and drinks | Implemented (`API_DOCS.md` §8) |
| 2 | `DashboardData.popular.shisha`: every shisha by its flavors | Implemented (`API_DOCS.md` §12) |

The earlier requests (`backend-change-request.md`, shisha priced by type, and `backend-change-request-order-details.md`, order customer/table and discard) are implemented too. Thank you.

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
