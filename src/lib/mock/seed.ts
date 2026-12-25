/**
 * Demo data: about two months of trade up to "now", so the dashboard always
 * has a live business day, history for reports, and running orders.
 * `createSeed` builds it once; `catchUp` adds the trade since it was last used.
 */
import { tableLabel } from "../format";
import { DEFAULT_TABLE_AREAS, orderTable } from "../tables";
import { addDays, businessDateOf, businessDayBounds, eachDay, weekdayIndex, type BusinessClock } from "../business-day";
import type {
  AuditEvent,
  CategoryId,
  Customer,
  MenuCategory,
  MenuItem,
  Order,
  OrderItem,
  PaymentMethod,
  Settings,
  ShishaTier,
  ShishaTierId,
  Staff,
} from "../types";
import { comboKeyOf, comboName, MAX_FLAVORS, recalc } from "./rules";

/** Audit wording for a line, as the backend writes it: "Premium shisha: Mint + Paan". */
const auditName = (line: Pick<OrderItem, "kind" | "shishaTier" | "name">) =>
  line.kind === "shisha" ? `${line.shishaTier === "premium" ? "Premium" : "Normal"} shisha: ${line.name}` : line.name;

export interface MockDb {
  version: number;
  /** When the demo was last changed, in ms. */
  activeAt: number;
  settings: Settings;
  staff: Staff[];
  categories: MenuCategory[];
  menu: MenuItem[];
  shishaTiers: ShishaTier[];
  customers: Customer[];
  orders: Order[];
  audit: AuditEvent[];
  seq: { order: number; id: number };
  /** Mock only: plain-text demo passwords. The real backend stores hashes. */
  credentials: Record<string, string>;
  sessions: { token: string; staffId: string; expiresAt: string }[];
  failedLogins: Record<string, { count: number; lockedUntil?: string }>;
}

export const DB_VERSION = 10;

/** Shisha is priced by type. Flavors listed in PREMIUM are Premium; the rest Normal. */
const TIER_PRICES: Record<ShishaTierId, number> = { normal: 2000, premium: 2400 };
const PREMIUM = new Set(["Blueberry", "Peach", "Kiwi", "Mango Ice"]);

/** Demo password for every seeded account (mock mode only). */
export const DEMO_PASSWORD = "frosty-demo";
const HISTORY_DAYS = 62;

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STAFF_SINCE = "2026-06-01T07:00:00.000Z";
export const STAFF: Staff[] = [
  { id: "stf_hamza", name: "Hamza Rauf", initials: "HR", username: "hamza", active: true, createdAt: STAFF_SINCE },
  { id: "stf_areeba", name: "Areeba Khan", initials: "AK", username: "areeba", active: true, createdAt: STAFF_SINCE },
  { id: "stf_bilal", name: "Bilal Siddiqui", initials: "BS", username: "bilal", active: true, createdAt: STAFF_SINCE },
  { id: "stf_mariam", name: "Mariam Yousuf", initials: "MY", username: "mariam", active: true, createdAt: STAFF_SINCE },
  { id: "stf_kamran", name: "Kamran Ali", initials: "KA", username: "kamran", active: false, createdAt: STAFF_SINCE },
];

/** Menu sections for food and drinks, so staff can find items quickly. */
const SECTION: Record<string, string> = {
  "Chicken Tikka Pizza": "Pizza", "Margherita Pizza": "Pizza", "Fajita Pizza": "Pizza",
  "Smash Beef Burger": "Burgers and sandwiches", "Zinger Burger": "Burgers and sandwiches", "Club Sandwich": "Burgers and sandwiches",
  "Loaded Fries": "Sides and snacks", "Pizza Fries": "Sides and snacks", "Nachos Grande": "Sides and snacks", "Buffalo Wings": "Sides and snacks",
  "Chicken Karahi (Half)": "Desi", "Seekh Kabab Platter": "Desi",
  "Alfredo Pasta": "Pasta", "Arrabbiata Pasta": "Pasta",
  "Fudge Brownie": "Desserts", "Molten Lava Cake": "Desserts",
  "Mint Margarita": "Mocktails", "Blue Lagoon": "Mocktails", "Fresh Lime": "Mocktails", "Peach Iced Tea": "Mocktails",
  "Doodh Patti Chai": "Tea", "Kashmiri Chai": "Tea",
  "Cold Coffee": "Coffee", "Espresso": "Coffee", "Cappuccino": "Coffee",
  "Oreo Shake": "Shakes", "Mango Shake": "Shakes",
  "Soft Drink": "Soft drinks and water", "Mineral Water": "Soft drinks and water",
};

const MENU: [CategoryId, string, number, string?][] = [
  ["food", "Chicken Tikka Pizza", 1850, "Hand-stretched, 10 inch, tikka chunks and jalapeño"],
  ["food", "Margherita Pizza", 1450, "Tomato, mozzarella, basil, 10 inch"],
  ["food", "Fajita Pizza", 1750, "Peppers, onion, fajita chicken, 10 inch"],
  ["food", "Smash Beef Burger", 1250, "Double patty, cheddar, house sauce"],
  ["food", "Zinger Burger", 990, "Crispy chicken, lettuce, mayo"],
  ["food", "Club Sandwich", 950, "Grilled chicken, egg, served with fries"],
  ["food", "Loaded Fries", 750, "Cheese sauce, chicken pops, garlic mayo"],
  ["food", "Pizza Fries", 820],
  ["food", "Nachos Grande", 890],
  ["food", "Buffalo Wings", 1100, "Eight pieces"],
  ["food", "Chicken Karahi (Half)", 1900, "Served with two naans"],
  ["food", "Seekh Kabab Platter", 1650, "Six seekh, raita, salad"],
  ["food", "Alfredo Pasta", 1450],
  ["food", "Arrabbiata Pasta", 1350],
  ["food", "Fudge Brownie", 650, "With vanilla ice cream"],
  ["food", "Molten Lava Cake", 750],
  ["beverage", "Mint Margarita", 450],
  ["beverage", "Blue Lagoon", 480],
  ["beverage", "Fresh Lime", 300],
  ["beverage", "Peach Iced Tea", 420],
  ["beverage", "Doodh Patti Chai", 250],
  ["beverage", "Kashmiri Chai", 350],
  ["beverage", "Cold Coffee", 550],
  ["beverage", "Espresso", 400],
  ["beverage", "Cappuccino", 520],
  ["beverage", "Oreo Shake", 650],
  ["beverage", "Mango Shake", 550],
  ["beverage", "Soft Drink", 180],
  ["beverage", "Mineral Water", 120],
  ["shisha", "Paan", 2000],
  ["shisha", "Mint", 1800],
  ["shisha", "Blueberry", 2000],
  ["shisha", "Double Apple", 2000],
  ["shisha", "Strawberry", 2000],
  ["shisha", "Grape", 1800],
  ["shisha", "Watermelon", 1800],
  ["shisha", "Lemon Mint", 1800],
  ["shisha", "Peach", 2000],
  ["shisha", "Gum Mint", 1800],
  ["shisha", "Kiwi", 0],
  ["shisha", "Mango Ice", 0],
];

const NAMES = [
  "Usman Tariq", "Hira Malik", "Zain Abbas", "Mahnoor Sheikh", "Ali Raza", "Ali Raza",
  "Fatima Noor", "Saad Qureshi", "Ayesha Siddiqui", "Hamid Butt", "Sana Javed", "Omer Farooq",
  "Rida Asghar", "Talha Mirza", "Mehwish Iqbal", "Danish Ahmed", "Zoya Hussain", "Fahad Chaudhry",
  "Laiba Zafar", "Waleed Akhtar", "Iqra Shahid", "Haris Nadeem", "Noor ul Ain", "Shahzaib Khan",
  "Anum Riaz", "Junaid Aslam", "Maryam Saleem", "Raffay Sohail", "Kinza Arif", "Bilal Ashraf",
  "Areej Fatima", "Moiz Kamal", "Sidra Yousaf", "Ahmed Bilal", "Emaan Rizvi", "Faizan Haider",
  "Hafsa Imran", "Taimoor Baig", "Rimsha Aziz", "Arsalan Shah", "Aiman Khalid", "Sheheryar Awan",
  "Mishal Anwar", "Daniyal Qazi", "Zara Ehsan", "Hassan Jamil", "Alina Waqar", "Usama Rehman",
  "Nimra Zahid", "Kashif Latif", "Amna Tahir", "Rehan Saeed", "Tooba Naveed", "Asad Mehmood",
  "Fiza Ali", "Shayan Malik", "Huma Rashid", "Obaid Ullah", "Sara Kazmi", "Mustafa Gill",
  "Dua Farhan", "Ibrahim Sadiq", "Hania Baig", "Adeel Hassan", "Mahrukh Zaidi", "Nabeel Anjum",
];

/** Relative traffic by business-day slot (slot 0 = 04:00). */
const SLOT_WEIGHTS = [
  0, 0, 0, 0, 0.2, 0.4, 0.6, 0.9, 1.2, 1.3, 1.1, 1.0, // 04:00 - 15:00
  1.3, 1.7, 2.3, 3.0, 3.6, 4.2, 4.6, 4.4, 3.6, 2.6, 1.6, 0.6, // 16:00 - 03:00
];

const FLAVOR_POPULARITY: Record<string, number> = {
  Paan: 5, Mint: 6, Blueberry: 4, "Double Apple": 4.5, Strawberry: 2.5, Grape: 2,
  Watermelon: 2, "Lemon Mint": 3, Peach: 2, "Gum Mint": 2.5, Kiwi: 1.2, "Mango Ice": 1.5,
};

/** Price rises during the demo's history: item, old price, days ago. Orders before it were sold at the old price. */
const PRICE_RISES: [string, number, number][] = [
  ["Cold Coffee", 500, 38],
  ["Chicken Tikka Pizza", 1750, 24],
  ["Mint Margarita", 420, 11],
];

const HOUR = 3_600_000;
const MIN = 60_000;
/** The demo always shows at least this many open and finished orders today. */
const MIN_RUNNING = 6;
const MIN_FINISHED = 9;
/** Only fill in missing trade after a break at least this long, so nothing appears by itself while someone is using it. */
const BREAK_MS = 2 * HOUR;
/** Orders left open longer than this before a break are settled during it. */
const LONGEST_STAY = 4 * HOUR;

const makeRand = (seed: number) => {
  const rand = mulberry32(seed);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)]!;
  const weighted = <T,>(items: T[], w: (t: T) => number) => {
    const total = items.reduce((s, t) => s + w(t), 0);
    let r = rand() * total;
    for (const t of items) {
      r -= w(t);
      if (r <= 0) return t;
    }
    return items[items.length - 1]!;
  };
  return { rand, pick, weighted };
};

const clockOf = (db: MockDb): BusinessClock => ({ tz: db.settings.timezone, startHour: db.settings.dayStartHour });

const byNewest = <T,>(key: (t: T) => string) => (a: T, b: T) => (key(a) < key(b) ? 1 : key(a) > key(b) ? -1 : 0);

/** Adds the restaurant's trade between two instants to `db`, as if staff had recorded it. */
function simulate(db: MockDb, fromMs: number, nowMs: number, seed: number) {
  const { rand, pick, weighted } = makeRand(seed);
  const clock = clockOf(db);
  const iso = (ms: number) => new Date(ms).toISOString();
  const id = (p: string) => `${p}_${(db.seq.id++).toString(36)}`;
  const today = businessDateOf(new Date(nowMs), clock);
  const staff = db.staff.filter((s) => s.active);
  const tables = (db.settings.tableAreas ?? DEFAULT_TABLE_AREAS).flatMap((a) => a.tables.map((t) => orderTable(a, t)));
  // Regulars come often: the earlier in the list, the more visits.
  const regulars = db.customers.map((c, i) => ({ c, weight: 1 / (1 + i * 0.12) }));
  const on = db.menu.filter((m) => m.available);
  const food = on.filter((m) => m.categoryId === "food");
  const drinks = on.filter((m) => m.categoryId === "beverage");
  const flavors = on.filter((m) => m.categoryId === "shisha");
  const rises = new Map(PRICE_RISES.map(([name, old, days]) => [name, { old, until: nowMs - days * 24 * HOUR }]));
  const priceAt = (m: MenuItem, ms: number) => {
    const r = rises.get(m.name);
    return r && ms < r.until ? r.old : m.basePrice;
  };

  const log = (e: Omit<AuditEvent, "id" | "actorName">) =>
    db.audit.push({ id: id("evt"), actorName: db.staff.find((s) => s.id === e.actorId)!.name, ...e });

  for (const day of eachDay(businessDateOf(new Date(fromMs), clock), today)) {
    const start = businessDayBounds(day, clock).start.getTime();
    const weekday = weekdayIndex(day); // Fri = 4, Sat = 5, Sun = 6
    const isToday = day === today;

    // Who came, when, and how long they stayed, in the order they arrived.
    const base = weekday === 4 || weekday === 5 ? 27 : weekday === 6 ? 22 : 15;
    let visits = Array.from({ length: Math.round(base * (0.8 + rand() * 0.4)) }, () => {
      const slot = weighted(SLOT_WEIGHTS.map((_, i) => i), (i) => SLOT_WEIGHTS[i]!);
      return { at: start + (slot + rand()) * HOUR, stay: (45 + rand() * 110) * MIN, keep: false };
    }).filter((v) => v.at > fromMs && v.at < nowMs - 3 * MIN);

    if (isToday) {
      const earliest = Math.max(start, fromMs);
      const open = db.orders.filter((o) => o.status === "running").length + visits.filter((v) => v.at + v.stay > nowMs).length;
      for (let i = open; i < MIN_RUNNING; i++) {
        const at = nowMs - (4 + rand() * 70) * MIN;
        if (at > earliest) visits.push({ at, stay: nowMs - at + HOUR, keep: true });
      }
      const finished =
        db.orders.filter((o) => o.businessDate === today && o.status === "completed").length + visits.filter((v) => v.at + v.stay <= nowMs).length;
      const from = Math.max(earliest, nowMs - 8 * HOUR);
      const room = nowMs - 60 * MIN - from;
      for (let i = finished; i < MIN_FINISHED && room > 0; i++)
        visits.push({ at: from + rand() * room, stay: (35 + rand() * 22) * MIN, keep: true });
    }
    visits = visits.sort((a, b) => a.at - b.at);

    // The shift: two people sign in, and out after closing.
    const shift = [...staff].sort(() => rand() - 0.5).slice(0, 2);
    shift.forEach((s, i) => {
      const inAt = start + (7 + i * 4 + rand()) * HOUR;
      const outAt = start + (19 + i * 2.5 + rand()) * HOUR;
      const base = { entity: "staff" as const, entityId: s.id, entityLabel: s.name, actorId: s.id };
      if (inAt > fromMs && inAt < nowMs) {
        log({ type: "auth.signed_in", at: iso(inAt), ...base });
        s.lastSignInAt = iso(inAt);
      }
      if (outAt > fromMs && outAt < nowMs) log({ type: "auth.signed_out", at: iso(outAt), ...base });
    });

    // Something runs out for part of the evening on some days.
    if (rand() < 0.3 && on.length) {
      const m = pick(on);
      const at = start + (13 + rand() * 4) * HOUR;
      const back = at + (2 + rand() * 3) * HOUR;
      if (at > fromMs && back < nowMs) {
        const base = { type: "menu.updated" as const, entity: "menu_item" as const, entityId: m.id, entityLabel: m.name, actorId: pick(shift).id };
        log({ ...base, at: iso(at), prev: "available: true", next: "available: false" });
        log({ ...base, at: iso(back), prev: "available: false", next: "available: true" });
      }
    }

    for (const { at: createdMs, stay, keep } of visits) {
      const created = iso(createdMs);
      const actor = pick(shift);
      const stillHere = isToday && createdMs + stay > nowMs;

      // Known by customer, table, or both. Two open orders never share a table.
      const known = regulars.filter((r) => r.c.createdAt <= created);
      const customer = rand() < 0.62 && known.length ? weighted(known, (r) => r.weight).c : undefined;
      const taken = stillHere ? new Set(db.orders.filter((o) => o.status === "running").map((o) => o.tableNumber)) : null;
      const free = taken ? tables.filter((t) => !taken.has(t)) : tables;
      const table = free.length && (!customer || rand() < 0.7) ? pick(free) : undefined;
      if (!customer && !table) continue;

      const order: Order = {
        id: id("ord"),
        number: db.seq.order++,
        customerId: customer?.id,
        customerName: customer?.name,
        tableNumber: table,
        status: "running",
        paymentStatus: "unpaid",
        businessDate: day,
        items: [],
        payments: [],
        subtotal: 0,
        total: 0,
        createdAt: created,
        updatedAt: created,
        createdBy: actor.id,
      };
      const about = { entity: "order" as const, entityId: order.id, entityLabel: `#${order.number}`, actorId: actor.id };
      log({
        type: "order.created", at: created, ...about,
        details: [order.customerName, order.tableNumber && tableLabel(order.tableNumber)].filter(Boolean).join(", "),
      });

      // Everything on the order happens before the guests leave, and before now.
      const last = Math.min(nowMs, createdMs + stay) - 2 * MIN;
      let t = createdMs;
      const tick = () => {
        t = Math.min(t + (0.5 + rand() * 4) * MIN, Math.max(last, createdMs));
        return iso(t);
      };
      const addLine = (line: Omit<OrderItem, "id" | "orderId" | "lineTotal" | "addedAt">) => {
        const at = tick();
        const existing = order.items.find(
          (i) => i.unitPrice === line.unitPrice && (line.kind === "menu" ? i.menuItemId === line.menuItemId : i.comboKey === line.comboKey),
        );
        if (existing) {
          log({
            type: "item.quantity_changed", at, ...about,
            prev: String(existing.quantity), next: String(existing.quantity + line.quantity), details: auditName(line),
          });
          existing.quantity += line.quantity;
          return;
        }
        order.items.push({ ...line, id: id("li"), orderId: order.id, lineTotal: 0, addedAt: at });
        log({ type: "item.added", at, ...about, next: `${line.quantity} × ${auditName(line)}` });
        if (line.unitPrice !== line.basePrice)
          log({ type: "item.price_changed", at, ...about, prev: String(line.basePrice), next: String(line.unitPrice), details: auditName(line) });
      };
      const addMenu = (m: MenuItem, quantity: number, off = 0) => {
        const basePrice = priceAt(m, createdMs);
        addLine({ kind: "menu", category: m.categoryId, menuItemId: m.id, name: m.name, basePrice, unitPrice: basePrice - off, quantity });
      };

      const shishas = rand() < 0.78 ? (rand() < 0.3 ? 2 : 1) + (rand() < 0.08 ? 1 : 0) : 0;
      for (let s = 0; s < shishas; s++) {
        const tier: ShishaTierId = rand() < 0.3 ? "premium" : "normal";
        const pool = flavors.filter((f) => f.shishaTier === tier);
        if (!pool.length) continue;
        const k = Math.min(pool.length, MAX_FLAVORS, rand() < 0.45 ? 1 : rand() < 0.85 ? 2 : 3);
        const chosen = new Set<MenuItem>();
        while (chosen.size < k) chosen.add(weighted(pool, (f) => FLAVOR_POPULARITY[f.name] ?? 1));
        const sel = [...chosen].map((f) => ({ id: id("fs"), flavorId: f.id, flavorName: f.name }));
        const basePrice = db.shishaTiers.find((x) => x.id === tier)!.price;
        addLine({
          kind: "shisha", category: "shisha", name: comboName(sel.map((x) => x.flavorName)), basePrice,
          unitPrice: rand() < 0.1 ? Math.max(0, basePrice - pick([100, 200, 300])) : basePrice,
          quantity: 1, flavors: sel, comboKey: comboKeyOf(sel.map((x) => x.flavorId)), shishaTier: tier,
        });
      }
      const drinkCount = Math.floor(rand() * 3) + (shishas ? 0 : 1);
      for (let d = 0; d < drinkCount && drinks.length; d++)
        addMenu(weighted(drinks, (x) => (x.name.includes("Chai") ? 3 : x.name.includes("Margarita") ? 3.5 : 1.4)), rand() < 0.35 ? 2 : 1);
      const foodCount = rand() < 0.55 ? Math.floor(rand() * 3) + 1 : 0;
      for (let f = 0; f < foodCount && food.length; f++)
        addMenu(weighted(food, (x) => (x.name.includes("Fries") ? 3 : x.name.includes("Pizza") ? 2.4 : 1.3)), 1, rand() < 0.04 ? 100 : 0);
      if (!order.items.length && on.length) {
        const m = pick(drinks.length ? drinks : on);
        if (m.categoryId !== "shisha") addMenu(m, 1);
      }

      // Now and then an item comes off again, or guests move table.
      if (order.items.length > 2 && rand() < 0.07) {
        const line = order.items.pop()!;
        log({ type: "item.removed", at: tick(), ...about, prev: `${line.quantity} × ${auditName(line)}` });
      }
      if (order.tableNumber && !stillHere && rand() < 0.04) {
        const label = () => [order.customerName, tableLabel(order.tableNumber!)].filter(Boolean).join(", ");
        const prev = label();
        order.tableNumber = pick(tables.filter((x) => x !== order.tableNumber));
        log({ type: "order.updated", at: tick(), ...about, prev, next: label() });
      }
      recalc(order);
      if (rand() < 0.03) {
        log({ type: "order.service_charge_changed", at: tick(), ...about, prev: String(order.serviceCharge), next: "0" });
        order.serviceCharge = 0;
        order.serviceChargeEdited = true;
        recalc(order);
      }
      order.updatedAt = iso(t);

      if (!stillHere && !keep && rand() < 0.065) {
        const at = iso(Math.min(t + (4 + rand() * 12) * MIN, nowMs - MIN));
        order.status = "cancelled";
        order.cancelledAt = at;
        order.updatedAt = at;
        order.cancellationReason = pick(["Customer left before service", "Duplicate order", "Customer changed their mind", undefined]);
        log({ type: "order.cancelled", at, ...about, details: order.cancellationReason });
      } else if (!stillHere) {
        settle(db, order, Math.min(createdMs + stay, nowMs - MIN), rand);
      }
      db.orders.push(order);
    }
  }
}

/** Takes payment for an order and completes it. */
function settle(db: MockDb, order: Order, ms: number, rand: () => number) {
  const at = new Date(ms).toISOString();
  const method: PaymentMethod = rand() < 0.58 ? "cash" : "online";
  const received = method === "cash" ? Math.ceil(order.total / 500) * 500 + (rand() < 0.3 ? 500 : 0) : order.total;
  const id = (p: string) => `${p}_${(db.seq.id++).toString(36)}`;
  order.payments.push({
    id: id("pay"), orderId: order.id, amount: order.total, amountReceived: received, method, status: "received", paidAt: at, actorId: order.createdBy,
  });
  order.paymentStatus = "paid";
  order.status = "completed";
  order.completedAt = at;
  order.updatedAt = at;
  const about = {
    entity: "order" as const, entityId: order.id, entityLabel: `#${order.number}`, actorId: order.createdBy,
    actorName: db.staff.find((s) => s.id === order.createdBy)?.name ?? "Staff", at,
  };
  db.audit.push({ id: id("evt"), type: "payment.recorded", next: String(order.total), details: method === "cash" ? `Cash, received ${received}` : "Online", ...about });
  db.audit.push({ id: id("evt"), type: "order.completed", ...about });
}

function sortNewestFirst(db: MockDb) {
  // Events in the same instant keep the order they were recorded in, newest first.
  db.audit.sort((a, b) => byNewest<AuditEvent>((e) => e.at)(a, b) || parseInt(b.id.split("_")[1]!, 36) - parseInt(a.id.split("_")[1]!, 36));
  db.orders.sort(byNewest((o) => o.createdAt));
}

/**
 * Brings saved demo data up to now after a break: guests who were still here
 * have paid, trade since then is filled in, and the oldest days drop off.
 * Everything changed in the demo stays. Returns whether anything changed.
 */
export function catchUp(db: MockDb, now = new Date()) {
  const nowMs = now.getTime();
  if (nowMs - db.activeAt < BREAK_MS) return false;
  const clock = clockOf(db);
  const { rand } = makeRand(Math.floor(nowMs / MIN));

  for (const o of db.orders) {
    const opened = new Date(o.createdAt).getTime();
    if (o.status !== "running" || !o.items.length || nowMs - opened < LONGEST_STAY) continue;
    const lastTouched = new Date(o.updatedAt).getTime();
    settle(db, o, Math.min(Math.max(opened + (60 + rand() * 90) * MIN, lastTouched + 5 * MIN), nowMs - MIN), rand);
  }

  const firstDay = addDays(businessDateOf(now, clock), -HISTORY_DAYS + 1);
  const oldest = businessDayBounds(firstDay, clock).start;
  simulate(db, Math.max(db.activeAt, oldest.getTime()), nowMs, Math.floor(nowMs / MIN));
  db.orders = db.orders.filter((o) => o.businessDate >= firstDay || o.status === "running");
  db.audit = db.audit.filter((e) => e.at >= oldest.toISOString());
  sortNewestFirst(db);
  db.activeAt = nowMs;
  return true;
}

export function createSeed(now = new Date()): MockDb {
  const { rand } = makeRand(0x5f3759df);
  const nowMs = now.getTime();
  const settings: Settings = {
    businessName: "Frosty Terrace", timezone: "Asia/Karachi", dayStartHour: 4, currency: "PKR", tableAreas: structuredClone(DEFAULT_TABLE_AREAS),
  };
  const clock = { tz: settings.timezone, startHour: settings.dayStartHour };
  const firstDay = addDays(businessDateOf(now, clock), -HISTORY_DAYS + 1);
  const opening = businessDayBounds(firstDay, clock).start.getTime();
  const seedOrigin = new Date(opening - 90 * 24 * HOUR).toISOString();
  const seq = { order: 1001, id: 1000 };
  const id = (p: string) => `${p}_${(seq.id++).toString(36)}`;

  const db: MockDb = {
    version: DB_VERSION,
    activeAt: nowMs,
    settings,
    staff: structuredClone(STAFF),
    categories: [
      { id: "food", name: "Food", active: true },
      { id: "beverage", name: "Drinks & Beverages", active: true },
      { id: "shisha", name: "Shisha", active: true },
    ],
    menu: MENU.map(([categoryId, name, basePrice, description]) => {
      const tier: ShishaTierId | null = categoryId === "shisha" ? (PREMIUM.has(name) ? "premium" : "normal") : null;
      const rise = PRICE_RISES.find(([n]) => n === name);
      return {
        id: id("itm"),
        categoryId,
        name,
        description: description ?? null,
        section: categoryId === "shisha" ? null : (SECTION[name] ?? null),
        basePrice: tier ? TIER_PRICES[tier] : basePrice,
        shishaTier: tier,
        available: !(name === "Pizza Fries" || name === "Kiwi"),
        createdAt: seedOrigin,
        updatedAt: rise ? new Date(nowMs - rise[2] * 24 * HOUR).toISOString() : seedOrigin,
      };
    }),
    shishaTiers: [
      { id: "normal", name: "Normal", price: TIER_PRICES.normal, updatedAt: seedOrigin },
      { id: "premium", name: "Premium", price: TIER_PRICES.premium, updatedAt: seedOrigin },
    ],
    // New customers keep joining over the two months.
    customers: NAMES.map((name) => {
      const joined = opening + (Math.floor(rand() * (HISTORY_DAYS + 30)) - 30) * 24 * HOUR + (12 + rand() * 8) * HOUR;
      const at = new Date(Math.min(joined, nowMs - (1 + rand() * 40) * HOUR)).toISOString();
      return { id: id("cus"), name, createdAt: at, updatedAt: at };
    }),
    orders: [],
    audit: [],
    seq,
    credentials: Object.fromEntries(STAFF.map((s) => [s.id, DEMO_PASSWORD])),
    sessions: [],
    failedLogins: {},
  };

  simulate(db, opening - 1, nowMs, 0x1f123bb5);

  const by = { actorId: "stf_hamza", actorName: "Hamza Rauf" };
  for (const c of db.customers)
    if (c.createdAt >= new Date(opening).toISOString())
      db.audit.push({ id: id("evt"), type: "customer.created", entity: "customer", entityId: c.id, entityLabel: c.name, at: c.createdAt, ...by });
  for (const [name, old, days] of PRICE_RISES) {
    const m = db.menu.find((x) => x.name === name)!;
    db.audit.push({
      id: id("evt"), type: "menu.updated", entity: "menu_item", entityId: m.id, entityLabel: name,
      at: new Date(nowMs - days * 24 * HOUR).toISOString(), prev: `basePrice: ${old}`, next: `basePrice: ${m.basePrice}`, ...by,
    });
  }
  const left = db.staff.find((s) => !s.active)!;
  left.lastSignInAt = new Date(nowMs - 31 * 24 * HOUR).toISOString();
  db.audit.push({
    id: id("evt"), type: "staff.updated", entity: "staff", entityId: left.id, entityLabel: left.name,
    at: new Date(nowMs - 30 * 24 * HOUR).toISOString(), details: "deactivated", ...by,
  });
  sortNewestFirst(db);
  return db;
}
