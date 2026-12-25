/**
 * In-browser mock backend. Implements the same operations the real API
 * will expose, persisted to localStorage so demo state survives reloads.
 * Nothing in the UI imports this file directly; it is reached through
 * `src/lib/api`.
 */
import { tableLabel, tableParts } from "../format";
import {
  addDays,
  businessDateOf,
  businessDayBounds,
  businessSlotOf,
  eachDay,
  setClock,
} from "../business-day";
import { USERNAME_RE, USERNAME_RULE } from "../username";
import type {
  AddItemInput,
  OrderItem,
  AuditEvent,
  AuditQuery,
  CheckoutInput,
  ClosingReport,
  Customer,
  CustomerReport,
  CustomerWithStats,
  DashboardData,
  DateRange,
  DaySeriesPoint,
  ExportParams,
  ExportReportId,
  HourBucket,
  MenuItem,
  MenuItemInput,
  NewOrderInput,
  Order,
  OrderDetailsInput,
  OrderQuery,
  PriceAdjustment,
  RangeReport,
  RankedEntry,
  Settings,
  ShishaTier,
  ShishaTierId,
  Staff,
  StaffInput,
  Totals,
} from "../types";
import { checkAreas, cleanAreas, describeAreas } from "../tables";
import { checkFlavors, comboKeyOf, comboName, duplicateMessage, findDuplicate, recalc } from "./rules";
import { catchUp, createSeed, DB_VERSION, type MockDb } from "./seed";

const STORAGE_KEY = "frosty-pos-mock-db";

export class ApiError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

let db: MockDb | null = null;
let actorId: string | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function load(): MockDb {
  if (db) return db;
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as MockDb;
        if (parsed.version === DB_VERSION) db = parsed;
      }
    } catch {
      /* corrupted storage falls through to a fresh seed */
    }
  }
  if (!db) {
    db = createSeed();
    persist();
  }
  setClock({ tz: db.settings.timezone, startHour: db.settings.dayStartHour });
  // Opened again after a break: fill in the trade since then, so "today" is never empty.
  if (catchUp(db)) persist();
  return db;
}

function persist() {
  if (typeof window === "undefined") return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 120);
}

/** Writes pending changes to storage now. */
export function flush() {
  if (!saveTimer || !db) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  db.activeAt = Date.now();
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    /* quota exceeded: demo keeps working in memory */
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flush);
  // Another tab saved: read its data on the next call instead of overwriting it.
  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY && !saveTimer) db = null;
  });
}

const nowIso = () => new Date().toISOString();
const nextId = (p: string) => `${p}_${(load().seq.id++).toString(36)}`;
function actor() {
  const a = load().staff.find((s) => s.id === actorId);
  if (!a) throw new ApiError("Your session has ended. Sign in again.", 401);
  return a;
}
const clock = () => ({ tz: load().settings.timezone, startHour: load().settings.dayStartHour });

function audit(e: Omit<AuditEvent, "id" | "actorId" | "actorName" | "at">) {
  const a = actor();
  load().audit.unshift({ id: nextId("evt"), actorId: a.id, actorName: a.name, at: nowIso(), ...e });
}

function findOrder(id: string) {
  const o = load().orders.find((x) => x.id === id);
  if (!o) throw new ApiError("Order not found", 404);
  return o;
}
function assertRunning(o: Order) {
  if (o.status !== "running") throw new ApiError(`Order #${o.number} is ${o.status} and can no longer change`, 409);
}

const inRange = (date: string, r?: DateRange) => !r || (date >= r.from && date <= r.to);

/* ------------------------------------------------------------------ */
/* Session                                                             */
/* ------------------------------------------------------------------ */

const SHIFT_MS = 12 * 60 * 60 * 1000;
const REMEMBER_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const LOCK_MS = 5 * 60 * 1000;

function randomToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

function checkPassword(pw: string | undefined) {
  if (!pw || pw.length < 8) throw new ApiError("Password must be at least 8 characters", 422);
}

export const auth = {
  /** Resolves the bearer token for every authenticated call; throws 401 when invalid. */
  authenticate(token: string | null) {
    const db = load();
    const now = Date.now();
    db.sessions = db.sessions.filter((s) => new Date(s.expiresAt).getTime() > now);
    const s = token ? db.sessions.find((x) => x.token === token) : undefined;
    const user = s && db.staff.find((u) => u.id === s.staffId && u.active);
    if (!user) {
      actorId = null;
      throw new ApiError("Your session has ended. Sign in again.", 401);
    }
    actorId = user.id;
    return user;
  },
  login(username: string, password: string, remember = false) {
    const db = load();
    const key = username.trim().toLowerCase();
    const lock = db.failedLogins[key];
    if (lock?.lockedUntil && new Date(lock.lockedUntil).getTime() > Date.now()) {
      const mins = Math.ceil((new Date(lock.lockedUntil).getTime() - Date.now()) / 60000);
      throw new ApiError(`Too many attempts. Try again in ${mins} minute${mins > 1 ? "s" : ""}.`, 429);
    }
    const user = db.staff.find((s) => s.username === key);
    if (!user || db.credentials[user.id] !== password) {
      const count = (lock?.count ?? 0) + 1;
      db.failedLogins[key] =
        count >= MAX_ATTEMPTS ? { count: 0, lockedUntil: new Date(Date.now() + LOCK_MS).toISOString() } : { count };
      persist();
      throw new ApiError("Username or password is incorrect", 401);
    }
    if (!user.active) throw new ApiError("This account is deactivated. Ask a colleague to reactivate it.", 403);
    delete db.failedLogins[key];
    const expiresAt = new Date(Date.now() + (remember ? REMEMBER_MS : SHIFT_MS)).toISOString();
    const token = randomToken();
    db.sessions.push({ token, staffId: user.id, expiresAt });
    user.lastSignInAt = nowIso();
    actorId = user.id;
    audit({ type: "auth.signed_in", entity: "staff", entityId: user.id, entityLabel: user.name, details: remember ? "Remembered device" : undefined });
    persist();
    return { token, expiresAt, user };
  },
  /** Signs in the first demo colleague without a password, for the switch in Settings. */
  demoSession() {
    const db = load();
    const user = db.staff.find((s) => s.active)!;
    const expiresAt = new Date(Date.now() + REMEMBER_MS).toISOString();
    const token = randomToken();
    db.sessions.push({ token, staffId: user.id, expiresAt });
    persist();
    return { token, expiresAt };
  },
  logout(token: string | null) {
    const db = load();
    const s = db.sessions.find((x) => x.token === token);
    if (s) {
      actorId = s.staffId;
      const u = actor();
      audit({ type: "auth.signed_out", entity: "staff", entityId: u.id, entityLabel: u.name });
      db.sessions = db.sessions.filter((x) => x.token !== token);
      persist();
    }
    actorId = null;
  },
  me() {
    return actor();
  },
  changePassword(current: string, next: string) {
    const db = load();
    const u = actor();
    if (db.credentials[u.id] !== current) throw new ApiError("Current password is incorrect", 422);
    checkPassword(next);
    if (next === current) throw new ApiError("Choose a password different from the current one", 422);
    db.credentials[u.id] = next;
    audit({ type: "auth.password_changed", entity: "staff", entityId: u.id, entityLabel: u.name });
    persist();
  },
};

export const staff = {
  list() {
    return [...load().staff].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  },
  create(input: StaffInput) {
    const db = load();
    const name = input.name.trim().replace(/\s+/g, " ");
    const username = input.username.trim().toLowerCase();
    if (!name) throw new ApiError("Name is required", 422);
    if (!USERNAME_RE.test(username)) throw new ApiError(USERNAME_RULE, 422);
    if (db.staff.some((s) => s.username === username)) throw new ApiError(`Username "${username}" is already taken`, 409);
    checkPassword(input.password);
    const s: Staff = { id: nextId("stf"), name, initials: initialsOf(name), username, active: true, createdAt: nowIso() };
    db.staff.push(s);
    db.credentials[s.id] = input.password!;
    audit({ type: "staff.created", entity: "staff", entityId: s.id, entityLabel: s.name, next: username });
    persist();
    return s;
  },
  update(id: string, patch: Partial<StaffInput>) {
    const db = load();
    const s = db.staff.find((x) => x.id === id);
    if (!s) throw new ApiError("Staff account not found", 404);
    if (patch.active === false && id === actorId) throw new ApiError("You cannot deactivate your own account", 409);
    const changes: string[] = [];
    if (patch.name !== undefined) {
      const name = patch.name.trim().replace(/\s+/g, " ");
      if (!name) throw new ApiError("Name is required", 422);
      if (name !== s.name) changes.push(`name: ${s.name} to ${name}`);
      s.name = name;
      s.initials = initialsOf(name);
    }
    if (patch.username !== undefined) {
      const username = patch.username.trim().toLowerCase();
      if (!USERNAME_RE.test(username)) throw new ApiError(USERNAME_RULE, 422);
      if (db.staff.some((x) => x.username === username && x.id !== id)) throw new ApiError(`Username "${username}" is already taken`, 409);
      if (username !== s.username) changes.push(`username: ${s.username} to ${username}`);
      s.username = username;
    }
    if (patch.active !== undefined && patch.active !== s.active) {
      changes.push(patch.active ? "reactivated" : "deactivated");
      s.active = patch.active;
      if (!s.active) db.sessions = db.sessions.filter((x) => x.staffId !== id);
    }
    if (changes.length) audit({ type: "staff.updated", entity: "staff", entityId: s.id, entityLabel: s.name, details: changes.join("; ") });
    persist();
    return s;
  },
  resetPassword(id: string, password: string) {
    const db = load();
    const s = db.staff.find((x) => x.id === id);
    if (!s) throw new ApiError("Staff account not found", 404);
    checkPassword(password);
    db.credentials[s.id] = password;
    db.sessions = db.sessions.filter((x) => x.staffId !== id);
    audit({ type: "staff.password_reset", entity: "staff", entityId: s.id, entityLabel: s.name });
    persist();
  },
};

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

export const settings = {
  get(): Settings {
    return load().settings;
  },
  update(patch: Partial<Settings>): Settings {
    const s = load().settings;
    if (patch.tableAreas) {
      const problem = checkAreas(patch.tableAreas);
      if (problem) throw new ApiError(problem, 422);
      patch = { ...patch, tableAreas: cleanAreas(patch.tableAreas) };
    }
    const changed = (Object.keys(patch) as (keyof Settings)[]).filter((k) => JSON.stringify(patch[k]) !== JSON.stringify(s[k]));
    const say = (v: Partial<Settings>, k: keyof Settings) => (k === "tableAreas" ? describeAreas(v.tableAreas ?? []) : `${k}: ${v[k]}`);
    if (!changed.length) return s;
    if (patch.dayStartHour !== undefined && (patch.dayStartHour < 0 || patch.dayStartHour > 8))
      throw new ApiError("Business day must start between 00:00 and 08:00");
    const prev = changed.map((k) => say(s, k)).join(", ");
    const next = changed.map((k) => say(patch, k)).join(", ");
    audit({
      type: "settings.updated", entity: "settings", entityId: "settings", entityLabel: "Settings", prev, next,
      details: prev === next ? "Tables renamed or reordered" : undefined,
    });
    Object.assign(s, patch);
    setClock({ tz: s.timezone, startHour: s.dayStartHour });
    persist();
    return s;
  },
  reset() {
    // Keep sign-ins alive for seeded accounts so a reset does not log you out.
    const sessions = load().sessions;
    db = createSeed();
    db.sessions = sessions.filter((s) => db!.staff.some((u) => u.id === s.staffId));
    persist();
    setClock({ tz: db.settings.timezone, startHour: db.settings.dayStartHour });
  },
};

/* ------------------------------------------------------------------ */
/* Menu                                                                */
/* ------------------------------------------------------------------ */

const tierOf = (id?: ShishaTierId | null) => load().shishaTiers.find((t) => t.id === (id ?? "normal"));
const tierPrice = (id?: ShishaTierId | null) => tierOf(id)?.price ?? 0;
const tierName = (id?: ShishaTierId | null) => tierOf(id)?.name ?? "Normal";
/** A line as the backend's audit log names it: "Premium shisha: Mint + Paan", or the item name. */
const auditName = (line: Pick<OrderItem, "kind" | "shishaTier" | "name">) => (line.kind === "shisha" ? `${tierName(line.shishaTier)} shisha: ${line.name}` : line.name);

export const menu = {
  categories() {
    return load().categories;
  },
  /** Shisha flavors carry their type's current price as basePrice. */
  list() {
    const db = load();
    return db.menu.map((m) => (m.categoryId === "shisha" ? { ...m, basePrice: tierPrice(m.shishaTier) } : m));
  },
  shishaTiers() {
    return load().shishaTiers;
  },
  updateShishaTier(id: ShishaTierId, patch: { name?: string; price?: number }): ShishaTier {
    const tier = load().shishaTiers.find((t) => t.id === id);
    if (!tier) throw new ApiError("Shisha type not found", 404);
    if (patch.name !== undefined && !patch.name.trim()) throw new ApiError("Name is required");
    if (patch.price !== undefined && !(Number.isInteger(patch.price) && patch.price > 0)) throw new ApiError("Price must be greater than zero");
    const changes: string[][] = [];
    if (patch.name !== undefined && patch.name.trim() !== tier.name) changes.push(["name", tier.name, patch.name.trim()]);
    if (patch.price !== undefined && patch.price !== tier.price) changes.push(["price", String(tier.price), String(patch.price)]);
    if (!changes.length) return tier;
    audit({
      type: "menu.updated", entity: "shisha_tier", entityId: tier.id, entityLabel: `${tier.name} shisha`,
      prev: changes.map(([k, p]) => `${k}: ${p}`).join(", "),
      next: changes.map(([k, , n]) => `${k}: ${n}`).join(", "),
    });
    if (patch.name !== undefined) tier.name = patch.name.trim();
    if (patch.price !== undefined) tier.price = patch.price;
    tier.updatedAt = nowIso();
    persist();
    return tier;
  },
  create(input: MenuItemInput): MenuItem {
    if (!input.name.trim()) throw new ApiError("Name is required");
    cleanSection(input.section);
    const shisha = input.categoryId === "shisha";
    if (shisha && !input.shishaTier) throw new ApiError("Choose Normal or Premium for this flavor");
    if (!shisha && !(input.basePrice > 0)) throw new ApiError("Price must be greater than zero");
    const taken = findDuplicate(load().menu, input);
    if (taken) throw new ApiError(duplicateMessage(taken), 409);
    const at = nowIso();
    const item: MenuItem = {
      id: nextId("itm"), ...input, name: input.name.trim(),
      basePrice: shisha ? tierPrice(input.shishaTier) : input.basePrice,
      shishaTier: shisha ? input.shishaTier : null,
      section: shisha ? null : cleanSection(input.section),
      createdAt: at, updatedAt: at,
    };
    load().menu.push(item);
    audit({ type: "menu.created", entity: "menu_item", entityId: item.id, entityLabel: item.name, next: shisha ? `${tierName(item.shishaTier)} flavor` : String(item.basePrice) });
    persist();
    return item;
  },
  update(id: string, patch: Partial<MenuItemInput>): MenuItem {
    const item = load().menu.find((m) => m.id === id);
    if (!item) throw new ApiError("Menu item not found", 404);
    if (patch.name !== undefined && !patch.name.trim()) throw new ApiError("Name is required");
    const shisha = (patch.categoryId ?? item.categoryId) === "shisha";
    patch = { ...patch };
    if (shisha) {
      delete patch.basePrice;
      // Flavors never have a section; moving an item into shisha clears it.
      patch.section = null;
    } else {
      if (patch.section !== undefined) patch.section = cleanSection(patch.section);
      if (patch.basePrice !== undefined && !(patch.basePrice > 0)) throw new ApiError("Price must be greater than zero");
    }
    if (shisha && patch.shishaTier === null) throw new ApiError("Choose Normal or Premium for this flavor");
    const keys = (Object.keys(patch) as (keyof MenuItemInput)[]).filter((k) => patch[k] !== undefined && (patch[k] ?? null) !== (item[k] ?? null));
    if (!keys.length) return item;
    if (keys.some((k) => k === "name" || k === "categoryId" || k === "shishaTier")) {
      const taken = findDuplicate(load().menu, { categoryId: item.categoryId, name: item.name, shishaTier: item.shishaTier, ...patch }, id);
      if (taken) throw new ApiError(duplicateMessage(taken), 409);
    }
    audit({
      type: "menu.updated", entity: "menu_item", entityId: item.id, entityLabel: item.name,
      prev: keys.map((k) => `${k}: ${item[k] ?? "none"}`).join(", "),
      next: keys.map((k) => `${k}: ${patch[k] ?? "none"}`).join(", "),
    });
    for (const k of keys) Object.assign(item, { [k]: patch[k] ?? (k === "section" ? null : undefined) });
    item.updatedAt = nowIso();
    persist();
    return item;
  },
  /** Orders keep their own copy of the item, so history and reports don't change. */
  remove(id: string): void {
    const db = load();
    const item = db.menu.find((m) => m.id === id);
    if (!item) throw new ApiError("Menu item not found", 404);
    db.menu = db.menu.filter((m) => m.id !== id);
    audit({ type: "menu.deleted", entity: "menu_item", entityId: item.id, entityLabel: item.name });
    persist();
  },
};

/** Section as the backend stores it: trimmed, inner spaces collapsed, empty as null, at most 40 characters. */
function cleanSection(section: string | null | undefined): string | null {
  const s = section?.trim().replace(/\s+/g, " ") || null;
  if (s && s.length > 40) throw new ApiError("Section can be up to 40 characters", 422);
  return s;
}

/* ------------------------------------------------------------------ */
/* Customers                                                           */
/* ------------------------------------------------------------------ */

function customerStats(): Map<string, { visits: number; spent: number; last?: string }> {
  const map = new Map<string, { visits: number; spent: number; last?: string }>();
  for (const o of load().orders) {
    if (o.status !== "completed" || !o.customerId) continue;
    const s = map.get(o.customerId) ?? { visits: 0, spent: 0 };
    s.visits++;
    s.spent += o.total;
    if (!s.last || o.completedAt! > s.last) s.last = o.completedAt;
    map.set(o.customerId, s);
  }
  return map;
}

export const customers = {
  list(search?: string): CustomerWithStats[] {
    const stats = customerStats();
    const q = search?.trim().toLowerCase();
    return load()
      .customers.filter((c) => !q || c.name.toLowerCase().includes(q))
      .map((c) => ({ ...c, visits: stats.get(c.id)?.visits ?? 0, totalSpent: stats.get(c.id)?.spent ?? 0, lastVisitAt: stats.get(c.id)?.last }))
      .sort((a, b) => b.visits - a.visits || a.name.localeCompare(b.name));
  },
  create(name: string): Customer {
    const clean = name.trim().replace(/\s+/g, " ");
    if (!clean) throw new ApiError("Customer name is required");
    const at = nowIso();
    const c: Customer = { id: nextId("cus"), name: clean, createdAt: at, updatedAt: at };
    load().customers.push(c);
    audit({ type: "customer.created", entity: "customer", entityId: c.id, entityLabel: c.name });
    persist();
    return c;
  },
  update(id: string, name: string): Customer {
    const c = load().customers.find((x) => x.id === id);
    if (!c) throw new ApiError("Customer not found", 404);
    const clean = name.trim().replace(/\s+/g, " ");
    if (!clean) throw new ApiError("Customer name is required");
    if (clean === c.name) return c;
    audit({ type: "customer.updated", entity: "customer", entityId: c.id, entityLabel: clean, prev: `name: ${c.name}`, next: `name: ${clean}` });
    c.name = clean;
    c.updatedAt = nowIso();
    // Running orders show the current name; completed history keeps its snapshot.
    for (const o of load().orders) if (o.customerId === id && o.status === "running") o.customerName = clean;
    persist();
    return c;
  },
};

/* ------------------------------------------------------------------ */
/* Orders                                                              */
/* ------------------------------------------------------------------ */

export const orders = {
  list(q: OrderQuery = {}): Order[] {
    const s = q.search?.trim().toLowerCase().replace(/^#/, "");
    return load().orders.filter((o) => {
      if (q.status && q.status !== "all" && o.status !== q.status) return false;
      if (!inRange(o.businessDate, q.range)) return false;
      if (q.method && q.method !== "all" && o.payments[0]?.method !== q.method) return false;
      if (s) {
        const hay = `${o.number} ${o.customerName ?? ""} ${o.tableNumber ? `table ${o.tableNumber} table ${tableParts(o.tableNumber)[1]} t${tableParts(o.tableNumber)[1]}` : ""}`.toLowerCase();
        if (!hay.includes(s)) return false;
      }
      return true;
    });
  },
  get(id: string): Order {
    return findOrder(id);
  },
  create(input: NewOrderInput): Order {
    const table = input.tableNumber?.trim() || undefined;
    let customer: Customer | undefined;
    if (input.customerId) {
      customer = load().customers.find((c) => c.id === input.customerId);
      if (!customer) throw new ApiError("Selected customer no longer exists", 404);
    } else if (input.newCustomerName?.trim()) {
      customer = customers.create(input.newCustomerName);
    }
    if (!customer && !table) throw new ApiError("Enter a customer name or a table number");

    const at = nowIso();
    const o: Order = {
      id: nextId("ord"),
      number: load().seq.order++,
      customerId: customer?.id,
      customerName: customer?.name,
      tableNumber: table,
      status: "running",
      paymentStatus: "unpaid",
      businessDate: businessDateOf(at, clock()),
      items: [],
      payments: [],
      subtotal: 0,
      total: 0,
      createdAt: at,
      updatedAt: at,
      createdBy: actor().id,
    };
    load().orders.unshift(o);
    audit({
      type: "order.created", entity: "order", entityId: o.id, entityLabel: `#${o.number}`,
      details: [o.customerName, o.tableNumber && tableLabel(o.tableNumber)].filter(Boolean).join(", "),
    });
    persist();
    return o;
  },
  update(orderId: string, input: OrderDetailsInput): Order {
    const o = findOrder(orderId);
    assertRunning(o);
    const label = (x: { customerName?: string; tableNumber?: string }) =>
      [x.customerName, x.tableNumber && tableLabel(x.tableNumber)].filter(Boolean).join(", ") || "None";
    const before = { customerName: o.customerName, tableNumber: o.tableNumber };

    let customer: Customer | null | undefined;
    if (input.newCustomerName?.trim()) customer = null; // created below, after validation
    else if (input.customerId === null) customer = null;
    else if (input.customerId) {
      customer = load().customers.find((c) => c.id === input.customerId);
      if (!customer) throw new ApiError("Selected customer no longer exists", 404);
    }
    const table = input.tableNumber === undefined ? o.tableNumber : input.tableNumber?.trim() || undefined;
    const hasCustomer = input.newCustomerName?.trim() ? true : customer === undefined ? !!o.customerId : !!customer;
    if (!hasCustomer && !table) throw new ApiError("Enter a customer name or a table number");

    if (input.newCustomerName?.trim()) customer = customers.create(input.newCustomerName);
    if (customer !== undefined) {
      o.customerId = customer?.id;
      o.customerName = customer?.name;
    }
    o.tableNumber = table;
    const prev = label(before);
    const next = label(o);
    if (prev === next) return o;
    o.updatedAt = nowIso();
    audit({ type: "order.updated", entity: "order", entityId: o.id, entityLabel: `#${o.number}`, prev, next });
    persist();
    return o;
  },
  discard(orderId: string): void {
    const o = findOrder(orderId);
    assertRunning(o);
    if (o.items.length || o.payments.length)
      throw new ApiError("Only an order with no items can be discarded. Cancel it instead", 409);
    const db = load();
    db.orders = db.orders.filter((x) => x.id !== o.id);
    audit({ type: "order.discarded", entity: "order", entityId: o.id, entityLabel: `#${o.number}` });
    persist();
  },
  addItem(orderId: string, input: AddItemInput): Order {
    const o = findOrder(orderId);
    assertRunning(o);
    if (!(input.quantity >= 1)) throw new ApiError("Quantity must be at least 1");
    const at = nowIso();
    let line: Order["items"][number] | undefined;

    if (input.kind === "menu") {
      const m = load().menu.find((x) => x.id === input.menuItemId);
      if (!m) throw new ApiError("Menu item not found", 404);
      if (!m.available) throw new ApiError(`${m.name} is marked unavailable`);
      const unitPrice = input.unitPrice ?? m.basePrice;
      line = o.items.find((i) => i.kind === "menu" && i.menuItemId === m.id && i.unitPrice === unitPrice);
      if (line) {
        const prev = line.quantity;
        line.quantity += input.quantity;
        audit({ type: "item.quantity_changed", entity: "order", entityId: o.id, entityLabel: `#${o.number}`, prev: String(prev), next: String(line.quantity), details: m.name });
      } else {
        line = {
          id: nextId("li"), orderId: o.id, kind: "menu", category: m.categoryId, menuItemId: m.id, name: m.name,
          basePrice: m.basePrice, unitPrice, quantity: input.quantity, lineTotal: 0, addedAt: at,
        };
        o.items.push(line);
        audit({ type: "item.added", entity: "order", entityId: o.id, entityLabel: `#${o.number}`, next: `${input.quantity} × ${m.name}` });
      }
    } else {
      const ids = [...new Set(input.flavorIds)];
      const fl = ids.map((fid) => load().menu.find((m) => m.id === fid && m.categoryId === "shisha"));
      if (!fl.length || fl.some((f) => !f)) throw new ApiError("Choose at least one valid flavor");
      const flavors = fl as MenuItem[];
      const off = flavors.find((f) => !f.available);
      if (off) throw new ApiError(`${off.name} is marked unavailable`);
      const check = checkFlavors(flavors);
      if ("error" in check) throw new ApiError(check.error);
      const basePrice = tierPrice(check.tier);
      const unitPrice = input.unitPrice ?? basePrice;
      if (!(unitPrice >= 0)) throw new ApiError("Price cannot be negative");
      const key = comboKeyOf(flavors.map((f) => f.id));
      const name = comboName(flavors.map((f) => f.name));
      const label = `${tierName(check.tier)} shisha: ${name}`;
      line = o.items.find((i) => i.kind === "shisha" && i.comboKey === key && i.shishaTier === check.tier && i.unitPrice === unitPrice);
      if (line) {
        const prev = line.quantity;
        line.quantity += input.quantity;
        audit({ type: "item.quantity_changed", entity: "order", entityId: o.id, entityLabel: `#${o.number}`, prev: String(prev), next: String(line.quantity), details: label });
      } else {
        line = {
          id: nextId("li"), orderId: o.id, kind: "shisha", category: "shisha", name, basePrice,
          unitPrice, quantity: input.quantity, lineTotal: 0, addedAt: at, comboKey: key, shishaTier: check.tier,
          flavors: flavors.map((f) => ({ id: nextId("fs"), flavorId: f.id, flavorName: f.name })),
        };
        o.items.push(line);
        audit({ type: "item.added", entity: "order", entityId: o.id, entityLabel: `#${o.number}`, next: `${input.quantity} × ${label}` });
        if (unitPrice !== basePrice)
          audit({ type: "item.price_changed", entity: "order", entityId: o.id, entityLabel: `#${o.number}`, prev: String(basePrice), next: String(unitPrice), details: label });
      }
    }
    o.updatedAt = at;
    recalc(o);
    persist();
    return o;
  },
  setQuantity(orderId: string, lineId: string, quantity: number): Order {
    const o = findOrder(orderId);
    assertRunning(o);
    const line = o.items.find((i) => i.id === lineId);
    if (!line) throw new ApiError("Line not found", 404);
    if (quantity <= 0) return orders.removeItem(orderId, lineId);
    if (quantity === line.quantity) return o;
    audit({ type: "item.quantity_changed", entity: "order", entityId: o.id, entityLabel: `#${o.number}`, prev: String(line.quantity), next: String(quantity), details: auditName(line) });
    line.quantity = quantity;
    o.updatedAt = nowIso();
    recalc(o);
    persist();
    return o;
  },
  setPrice(orderId: string, lineId: string, unitPrice: number): Order {
    const o = findOrder(orderId);
    assertRunning(o);
    const line = o.items.find((i) => i.id === lineId);
    if (!line) throw new ApiError("Line not found", 404);
    if (!(unitPrice >= 0) || !Number.isFinite(unitPrice)) throw new ApiError("Enter a valid price");
    if (unitPrice === line.unitPrice) return o;
    audit({ type: "item.price_changed", entity: "order", entityId: o.id, entityLabel: `#${o.number}`, prev: String(line.unitPrice), next: String(unitPrice), details: auditName(line) });
    line.unitPrice = Math.round(unitPrice);
    o.updatedAt = nowIso();
    recalc(o);
    persist();
    return o;
  },
  /** `null` goes back to the usual charge for the bill; 0 removes it. */
  setServiceCharge(orderId: string, amount: number | null): Order {
    const o = findOrder(orderId);
    assertRunning(o);
    if (amount !== null && !(Number.isInteger(amount) && amount >= 0)) throw new ApiError("Service charge must be a whole number, 0 or more", 422);
    const before = o.serviceCharge ?? 0;
    o.serviceChargeEdited = amount !== null;
    if (amount !== null) o.serviceCharge = amount;
    recalc(o);
    if (o.serviceCharge !== before)
      audit({ type: "order.service_charge_changed", entity: "order", entityId: o.id, entityLabel: `#${o.number}`, prev: String(before), next: String(o.serviceCharge) });
    o.updatedAt = nowIso();
    persist();
    return o;
  },
  removeItem(orderId: string, lineId: string, reason?: string): Order {
    const o = findOrder(orderId);
    assertRunning(o);
    const line = o.items.find((i) => i.id === lineId);
    if (!line) throw new ApiError("Line not found", 404);
    o.items = o.items.filter((i) => i.id !== lineId);
    audit({ type: "item.removed", entity: "order", entityId: o.id, entityLabel: `#${o.number}`, prev: `${line.quantity} × ${auditName(line)}`, details: reason });
    o.updatedAt = nowIso();
    recalc(o);
    persist();
    return o;
  },
  checkout(orderId: string, input: CheckoutInput): Order {
    const o = findOrder(orderId);
    assertRunning(o);
    if (!o.items.length) throw new ApiError("Add at least one item before completing the order");
    if (o.paymentStatus === "paid") throw new ApiError("Payment already recorded", 409);
    if (input.amountReceived < o.total)
      throw new ApiError("Amount received is less than the order total. Split payments are not supported");
    const at = nowIso();
    o.payments.push({
      id: nextId("pay"), orderId: o.id, amount: o.total, amountReceived: input.amountReceived,
      method: input.method, status: "received", paidAt: at, actorId: actor().id,
    });
    o.paymentStatus = "paid";
    audit({ type: "payment.recorded", entity: "order", entityId: o.id, entityLabel: `#${o.number}`, next: String(o.total), details: input.method === "cash" ? `Cash, received ${input.amountReceived}` : "Online" });
    o.status = "completed";
    o.completedAt = at;
    o.updatedAt = at;
    audit({ type: "order.completed", entity: "order", entityId: o.id, entityLabel: `#${o.number}` });
    persist();
    return o;
  },
  cancel(orderId: string, reason?: string): Order {
    const o = findOrder(orderId);
    assertRunning(o);
    if (o.paymentStatus === "paid") throw new ApiError("Paid orders cannot be cancelled", 409);
    const at = nowIso();
    o.status = "cancelled";
    o.cancelledAt = at;
    o.updatedAt = at;
    o.cancellationReason = reason?.trim() || undefined;
    audit({ type: "order.cancelled", entity: "order", entityId: o.id, entityLabel: `#${o.number}`, details: o.cancellationReason });
    persist();
    return o;
  },
};

/* ------------------------------------------------------------------ */
/* Audit                                                               */
/* ------------------------------------------------------------------ */

export const auditLog = {
  list(q: AuditQuery = {}, offset = 0, limit = 60) {
    const s = q.search?.trim().toLowerCase();
    const c = clock();
    const rows = load().audit.filter((e) => {
      if (q.orderId && e.entityId !== q.orderId) return false;
      if (q.type && q.type !== "all" && e.type !== q.type) return false;
      if (q.types?.length && !q.types.includes(e.type)) return false;
      if (q.range && !inRange(businessDateOf(e.at, c), q.range)) return false;
      if (s) {
        const hay = `${e.entityLabel} ${e.actorName} ${e.details ?? ""} ${e.prev ?? ""} ${e.next ?? ""} ${e.type}`.toLowerCase();
        if (!hay.includes(s)) return false;
      }
      return true;
    });
    return { items: rows.slice(offset, offset + limit), total: rows.length };
  },
};

/* ------------------------------------------------------------------ */
/* Reports                                                             */
/* ------------------------------------------------------------------ */

function totalsOf(list: Order[]): Totals {
  const t: Totals = { revenue: 0, serviceCharges: 0, cash: 0, online: 0, orders: list.length, completed: 0, running: 0, cancelled: 0, averageOrderValue: 0 };
  for (const o of list) {
    t[o.status]++;
    if (o.status === "completed" && o.paymentStatus === "paid") {
      t.serviceCharges! += o.serviceCharge ?? 0;
      for (const p of o.payments) {
        t.revenue += p.amount;
        t[p.method] += p.amount;
      }
    }
  }
  t.averageOrderValue = t.completed ? t.revenue / t.completed : 0;
  return t;
}

function rank(list: Order[], category: "food" | "beverage" | "shisha"): RankedEntry[] {
  const map = new Map<string, RankedEntry>();
  for (const o of list)
    for (const i of o.items) {
      if (i.category !== category) continue;
      const key = i.kind === "shisha" ? i.comboKey! : i.menuItemId!;
      const e = map.get(key) ?? { key, label: i.name, quantity: 0, sales: 0 };
      e.quantity += i.quantity;
      e.sales += i.lineTotal;
      map.set(key, e);
    }
  return [...map.values()].sort((a, b) => b.quantity - a.quantity || b.sales - a.sales);
}

function rankFlavors(list: Order[]): RankedEntry[] {
  const map = new Map<string, RankedEntry>();
  for (const o of list)
    for (const i of o.items) {
      if (i.kind !== "shisha" || !i.flavors) continue;
      for (const f of i.flavors) {
        const e = map.get(f.flavorId) ?? { key: f.flavorId, label: f.flavorName, quantity: 0, sales: 0 };
        e.quantity += i.quantity;
        e.sales += i.lineTotal / i.flavors.length;
        map.set(f.flavorId, e);
      }
    }
  return [...map.values()].sort((a, b) => b.quantity - a.quantity);
}

const rankCombos = (list: Order[]) => rank(list, "shisha").filter((e) => e.key.includes("+"));

function adjustmentsOf(list: Order[]): PriceAdjustment[] {
  const out: PriceAdjustment[] = [];
  for (const o of list)
    for (const i of o.items)
      if (i.unitPrice !== i.basePrice)
        out.push({
          orderId: o.id, orderNumber: o.number, businessDate: o.businessDate, itemName: i.kind === "shisha" ? `Shisha: ${i.name}` : i.name,
          quantity: i.quantity, basePrice: i.basePrice, unitPrice: i.unitPrice, difference: (i.unitPrice - i.basePrice) * i.quantity, status: o.status,
        });
  return out;
}

const completedOnly = (list: Order[]) => list.filter((o) => o.status === "completed");
const sumQty = (list: Order[], cat: string) =>
  list.reduce((s, o) => s + o.items.filter((i) => i.category === cat).reduce((a, i) => a + i.quantity, 0), 0);

export const reports = {
  dashboard(businessDate: string): DashboardData {
    const all = load().orders;
    const c = clock();
    const day = all.filter((o) => o.businessDate === businessDate);
    const prevDate = addDays(businessDate, -1);
    const isToday = businessDate === businessDateOf(new Date(), c);
    // Compare like with like: on the live day, yesterday up to this time of day.
    const cutoff = new Date(Date.now() - 86_400_000).toISOString();
    const prev = all.filter((o) => o.businessDate === prevDate && (!isToday || o.createdAt <= cutoff));
    const prevTotals = totalsOf(prev);
    if (isToday) {
      // Revenue yesterday counts only what had been collected by this time.
      prevTotals.revenue = prev.reduce((s, o) => s + (o.status === "completed" && o.completedAt! <= cutoff ? o.total : 0), 0);
    }

    const hourly: HourBucket[] = Array.from({ length: 24 }, (_, slot) => ({ slot, hour: (slot + c.startHour) % 24, revenue: 0, orders: 0, paidOrders: 0 }));
    for (const o of day) {
      hourly[businessSlotOf(o.createdAt, c)]!.orders++;
      if (o.status === "completed" && o.completedAt) {
        // Money lands in the hour it was paid; payment after the day ended counts in its last hour.
        const slot = businessDateOf(o.completedAt, c) === o.businessDate ? businessSlotOf(o.completedAt, c) : 23;
        const b = hourly[slot]!;
        b.revenue += o.total;
        b.paidOrders++;
      }
    }
    const live = day.filter((o) => o.status !== "cancelled");
    return {
      businessDate,
      totals: totalsOf(day),
      previous: prevTotals,
      hourly,
      popular: {
        food: rank(live, "food").slice(0, 6),
        beverage: rank(live, "beverage").slice(0, 6),
        flavors: rankFlavors(live).slice(0, 6),
        combos: rankCombos(live).slice(0, 6),
        shisha: rank(live, "shisha").slice(0, 6),
      },
      runningOrders: all.filter((o) => o.status === "running").sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)),
    };
  },

  range(range: DateRange): RangeReport {
    const list = load().orders.filter((o) => inRange(o.businessDate, range));
    const done = completedOnly(list);
    const series: DaySeriesPoint[] = eachDay(range.from, range.to).map((date) => ({ date, revenue: 0, orders: 0, cash: 0, online: 0 }));
    const idx = new Map(series.map((p, i) => [p.date, i]));
    for (const o of list) {
      const p = series[idx.get(o.businessDate)!];
      if (!p) continue;
      p.orders++;
      if (o.status === "completed") for (const pay of o.payments) {
        p.revenue += pay.amount;
        p[pay.method] += pay.amount;
      }
    }
    return {
      range,
      totals: totalsOf(list),
      series,
      items: { food: rank(done, "food"), beverage: rank(done, "beverage"), shisha: rank(done, "shisha") },
      flavors: rankFlavors(done),
      combos: rankCombos(done),
      adjustments: adjustmentsOf(list.filter((o) => o.status !== "cancelled")),
      customers: customerReport(range),
    };
  },

  closing(businessDate: string): ClosingReport {
    const list = load().orders.filter((o) => o.businessDate === businessDate);
    const done = completedOnly(list);
    const { start, end } = businessDayBounds(businessDate, clock());
    return {
      businessDate,
      startsAt: start.toISOString(),
      endsAt: new Date(end.getTime() - 1000).toISOString(),
      totals: totalsOf(list),
      quantities: { food: sumQty(done, "food"), beverage: sumQty(done, "beverage"), shisha: sumQty(done, "shisha") },
      items: { food: rank(done, "food"), beverage: rank(done, "beverage"), shisha: rank(done, "shisha") },
      flavors: rankFlavors(done),
      combos: rankCombos(done),
      adjustments: adjustmentsOf(list.filter((o) => o.status !== "cancelled")),
      runningOrders: list.filter((o) => o.status === "running"),
    };
  },
};

/** The rows behind an export, from the same queries the screens use. */
export function exportSource(report: ExportReportId, p: ExportParams) {
  const day = p.businessDate ?? p.range?.to;
  if (report === "closing" && !day) throw new ApiError("Choose a business date", 422);
  if (!p.range && !["closing", "orders", "audit"].includes(report)) throw new ApiError("Choose a date range", 422);
  const names = new Map(load().staff.map((s) => [s.id, s.name]));
  return {
    business: load().settings.businessName,
    closing: report === "closing" ? reports.closing(day!) : null,
    range: report !== "closing" && p.range ? reports.range(p.range) : null,
    orders: report === "orders" ? orders.list({ status: p.status, method: p.method, search: p.search, range: p.range }) : [],
    audit: report === "audit" ? auditLog.list({ search: p.search, types: p.types, range: p.range }, 0, Infinity).items : [],
    customers: report === "customers" ? customers.list().map((c) => ({ ...c, periodVisits: periodVisits(c.id, p.range!) })) : [],
    staffNames: Object.fromEntries(names) as Record<string, string>,
  };
}
export type ExportSource = ReturnType<typeof exportSource>;

const periodVisits = (customerId: string, range: DateRange) =>
  load().orders.filter((o) => o.customerId === customerId && o.status === "completed" && inRange(o.businessDate, range)).length;

function customerReport(range: DateRange): CustomerReport {
  const c = clock();
  const stats = customerStats();
  const all = load().customers;
  const endIso = businessDayBounds(range.to, c).end.toISOString();
  const periodVisits = new Map<string, number>();
  const visitsBefore = new Map<string, number>();
  for (const o of load().orders) {
    if (o.status !== "completed" || !o.customerId) continue;
    if (inRange(o.businessDate, range)) periodVisits.set(o.customerId, (periodVisits.get(o.customerId) ?? 0) + 1);
    else if (o.businessDate < range.from) visitsBefore.set(o.customerId, (visitsBefore.get(o.customerId) ?? 0) + 1);
  }
  let repeat = 0;
  for (const [id, n] of periodVisits) if (n + (visitsBefore.get(id) ?? 0) >= 2) repeat++;
  const frequent = all
    .filter((x) => periodVisits.has(x.id))
    .map((x) => ({ ...x, visits: stats.get(x.id)?.visits ?? 0, totalSpent: stats.get(x.id)?.spent ?? 0, lastVisitAt: stats.get(x.id)?.last, periodVisits: periodVisits.get(x.id)! }))
    .sort((a, b) => b.periodVisits - a.periodVisits || b.visits - a.visits)
    .slice(0, 12);
  return {
    totalRegistered: all.filter((x) => x.createdAt < endIso).length,
    newInPeriod: all.filter((x) => inRange(businessDateOf(x.createdAt, c), range)).length,
    repeatInPeriod: repeat,
    visitsInPeriod: [...periodVisits.values()].reduce((s, n) => s + n, 0),
    frequent,
  };
}
