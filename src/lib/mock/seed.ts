/**
 * Deterministic demo data. Generated relative to "now" so the dashboard
 * always has a live business day, history for reports, and running orders.
 */
import { tableLabel } from "../format";
import { DEFAULT_TABLE_AREAS, orderTable } from "../tables";
import {
  addDays,
  businessDayBounds,
  DEFAULT_CLOCK,
  todayBusinessDate,
} from "../business-day";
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

const seedTables = DEFAULT_TABLE_AREAS.flatMap((a) => a.tables.map((t) => orderTable(a, t)));

export const DB_VERSION = 9;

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

export function createSeed(now = new Date()): MockDb {
  const rand = mulberry32(0x5f3759df);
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

  let idSeq = 1000;
  const id = (p: string) => `${p}_${(idSeq++).toString(36)}`;
  const nowMs = now.getTime();
  const today = todayBusinessDate();
  const firstDay = addDays(today, -HISTORY_DAYS + 1);
  const seedOrigin = businessDayBounds(addDays(firstDay, -90)).start.toISOString();

  const categories: MenuCategory[] = [
    { id: "food", name: "Food", active: true },
    { id: "beverage", name: "Drinks & Beverages", active: true },
    { id: "shisha", name: "Shisha", active: true },
  ];

  const shishaTiers: ShishaTier[] = [
    { id: "normal", name: "Normal", price: TIER_PRICES.normal, updatedAt: seedOrigin },
    { id: "premium", name: "Premium", price: TIER_PRICES.premium, updatedAt: seedOrigin },
  ];

  const menu: MenuItem[] = MENU.map(([categoryId, name, basePrice, description]) => {
    const tier: ShishaTierId | null = categoryId === "shisha" ? (PREMIUM.has(name) ? "premium" : "normal") : null;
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
      updatedAt: seedOrigin,
    };
  });
  const food = menu.filter((m) => m.categoryId === "food");
  const drinks = menu.filter((m) => m.categoryId === "beverage");
  const flavors = menu.filter((m) => m.categoryId === "shisha");

  // Customers join over time; frequency follows a long tail.
  const customers: (Customer & { weight: number })[] = NAMES.map((name, i) => {
    const joinedDay = addDays(firstDay, Math.floor(rand() * (HISTORY_DAYS + 30)) - 30);
    const start = businessDayBounds(joinedDay).start.getTime() + (12 + rand() * 12) * 3_600_000;
    const at = new Date(Math.min(start, nowMs - 86_400_000)).toISOString();
    return { id: id("cus"), name, createdAt: at, updatedAt: at, weight: 1 / (1 + i * 0.12) };
  });

  const orders: Order[] = [];
  const audit: AuditEvent[] = [];
  let orderNo = 1001;
  const staffOf = () => weighted(STAFF, (s) => (s.id === "stf_hamza" ? 2 : 1));

  const log = (e: Omit<AuditEvent, "id" | "actorName">) => {
    const actor = STAFF.find((s) => s.id === e.actorId)!;
    audit.push({ id: id("evt"), actorName: actor.name, ...e });
  };

  for (let day = firstDay; day <= today; day = addDays(day, 1)) {
    const { start } = businessDayBounds(day, DEFAULT_CLOCK);
    const dow = new Date(start).getUTCDay(); // Fri = 5, Sat = 6
    const isToday = day === today;
    const base = dow === 5 || dow === 6 ? 27 : dow === 0 ? 22 : 15;
    const count = Math.round(base * (0.8 + rand() * 0.4));

    for (let n = 0; n < count; n++) {
      const slot = weighted(
        Array.from({ length: 24 }, (_, i) => i),
        (i) => SLOT_WEIGHTS[i]!,
      );
      const createdMs = start.getTime() + (slot + rand()) * 3_600_000;
      if (createdMs > nowMs - 3 * 60_000) continue;
      const created = new Date(createdMs).toISOString();
      const actor = staffOf();

      // Identification: table only, customer only, or both.
      const eligible = customers.filter((c) => c.createdAt <= created);
      const r = rand();
      const customer = r < 0.62 && eligible.length ? weighted(eligible, (c) => c.weight) : undefined;
      const table = !customer || rand() < 0.7 ? pick(seedTables) : undefined;

      const order: Order = {
        id: id("ord"),
        number: orderNo++,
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
      log({
        type: "order.created", entity: "order", entityId: order.id, entityLabel: `#${order.number}`,
        actorId: actor.id, at: created,
        details: [order.customerName, order.tableNumber && tableLabel(order.tableNumber)].filter(Boolean).join(", "),
      });

      let t = createdMs + 60_000;
      const addLine = (line: Omit<OrderItem, "id" | "orderId" | "lineTotal" | "addedAt">) => {
        t += Math.floor(rand() * 4 * 60_000);
        const at = new Date(Math.min(t, nowMs - 60_000)).toISOString();
        const existing = order.items.find(
          (i) =>
            i.unitPrice === line.unitPrice &&
            ((line.kind === "menu" && i.menuItemId === line.menuItemId) ||
              (line.kind === "shisha" && i.comboKey === line.comboKey)),
        );
        if (existing) existing.quantity += line.quantity;
        else
          order.items.push({ ...line, id: id("li"), orderId: order.id, lineTotal: 0, addedAt: at });
        log({
          type: "item.added", entity: "order", entityId: order.id, entityLabel: `#${order.number}`,
          actorId: actor.id, at, next: `${line.quantity} × ${auditName(line)}`,
        });
        if (line.unitPrice !== line.basePrice) {
          log({
            type: "item.price_changed", entity: "order", entityId: order.id, entityLabel: `#${order.number}`,
            actorId: actor.id, at, prev: String(line.basePrice), next: String(line.unitPrice), details: auditName(line),
          });
        }
      };

      // Shishas
      const shishaCount = rand() < 0.78 ? (rand() < 0.3 ? 2 : 1) + (rand() < 0.08 ? 1 : 0) : 0;
      for (let s = 0; s < shishaCount; s++) {
        const tier: ShishaTierId = rand() < 0.3 ? "premium" : "normal";
        const pool = flavors.filter((f) => f.shishaTier === tier);
        const k = Math.min(pool.length, MAX_FLAVORS, rand() < 0.45 ? 1 : rand() < 0.85 ? 2 : 3);
        const chosen = new Set<(typeof flavors)[number]>();
        while (chosen.size < k) chosen.add(weighted(pool, (f) => FLAVOR_POPULARITY[f.name] ?? 1));
        const sel = [...chosen].map((f) => ({ id: id("fs"), flavorId: f.id, flavorName: f.name }));
        const basePrice = TIER_PRICES[tier];
        const adjusted = rand() < 0.1 ? basePrice - pick([100, 200, 300]) : basePrice;
        addLine({
          kind: "shisha", category: "shisha", name: comboName(sel.map((x) => x.flavorName)),
          basePrice, unitPrice: adjusted, quantity: 1, flavors: sel, comboKey: comboKeyOf(sel.map((x) => x.flavorId)), shishaTier: tier,
        });
      }
      // Drinks
      const drinkCount = Math.floor(rand() * 3) + (shishaCount ? 0 : 1);
      for (let d = 0; d < drinkCount; d++) {
        const m = weighted(drinks, (x) => (x.name.includes("Chai") ? 3 : x.name.includes("Margarita") ? 3.5 : 1.4));
        addLine({
          kind: "menu", category: "beverage", menuItemId: m.id, name: m.name,
          basePrice: m.basePrice, unitPrice: m.basePrice, quantity: rand() < 0.35 ? 2 : 1,
        });
      }
      // Food
      const foodCount = rand() < 0.55 ? Math.floor(rand() * 3) + 1 : 0;
      for (let f = 0; f < foodCount; f++) {
        const m = weighted(food, (x) => (x.name.includes("Fries") ? 3 : x.name.includes("Pizza") ? 2.4 : 1.3));
        addLine({
          kind: "menu", category: "food", menuItemId: m.id, name: m.name, basePrice: m.basePrice,
          unitPrice: rand() < 0.04 ? m.basePrice - 100 : m.basePrice, quantity: 1,
        });
      }
      if (!order.items.length) {
        const m = pick(drinks);
        addLine({ kind: "menu", category: "beverage", menuItemId: m.id, name: m.name, basePrice: m.basePrice, unitPrice: m.basePrice, quantity: 1 });
      }
      recalc(order);

      // Lifecycle
      const ageMin = (nowMs - createdMs) / 60_000;
      const stayMin = 45 + rand() * 110;
      const stillHere = isToday && ageMin < stayMin;
      if (stillHere) {
        order.updatedAt = new Date(t).toISOString();
      } else if (rand() < 0.065) {
        const at = new Date(createdMs + (10 + rand() * 30) * 60_000).toISOString();
        order.status = "cancelled";
        order.cancelledAt = at;
        order.updatedAt = at;
        order.cancellationReason = pick([
          "Customer left before service",
          "Duplicate order",
          "Customer changed their mind",
          undefined,
          undefined,
        ]);
        log({
          type: "order.cancelled", entity: "order", entityId: order.id, entityLabel: `#${order.number}`,
          actorId: actor.id, at, details: order.cancellationReason,
        });
      } else {
        const at = new Date(Math.min(createdMs + stayMin * 60_000, nowMs - 60_000)).toISOString();
        const method: PaymentMethod = rand() < 0.58 ? "cash" : "online";
        const received =
          method === "cash" ? Math.ceil(order.total / 500) * 500 + (rand() < 0.3 ? 500 : 0) : order.total;
        order.payments.push({
          id: id("pay"), orderId: order.id, amount: order.total, amountReceived: received, method,
          status: "received", paidAt: at, actorId: actor.id,
        });
        order.paymentStatus = "paid";
        order.status = "completed";
        order.completedAt = at;
        order.updatedAt = at;
        log({
          type: "payment.recorded", entity: "order", entityId: order.id, entityLabel: `#${order.number}`,
          actorId: actor.id, at, next: String(order.total), details: method === "cash" ? "Cash" : "Online",
        });
        log({ type: "order.completed", entity: "order", entityId: order.id, entityLabel: `#${order.number}`, actorId: actor.id, at });
      }
      orders.push(order);
    }
  }

  for (const c of customers) {
    if (c.createdAt >= businessDayBounds(firstDay).start.toISOString()) {
      log({ type: "customer.created", entity: "customer", entityId: c.id, entityLabel: c.name, actorId: "stf_hamza", at: c.createdAt });
    }
  }

  audit.sort((a, b) => (a.at < b.at ? 1 : -1));
  orders.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  return {
    version: DB_VERSION,
    settings: { businessName: "Frosty Terrace", timezone: "Asia/Karachi", dayStartHour: 4, currency: "PKR", tableAreas: structuredClone(DEFAULT_TABLE_AREAS) },
    staff: STAFF,
    categories,
    menu,
    shishaTiers,
    customers: customers.map((c) => ({ id: c.id, name: c.name, createdAt: c.createdAt, updatedAt: c.updatedAt })),
    orders,
    audit,
    seq: { order: orderNo, id: idSeq },
    credentials: Object.fromEntries(STAFF.map((s) => [s.id, DEMO_PASSWORD])),
    sessions: [],
    failedLogins: {},
  };
}
