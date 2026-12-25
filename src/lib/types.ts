/**
 * Domain types for Frosty Terrace POS.
 * These mirror the logical data model in the PRD (section 17) and are the
 * contract between the UI and the API layer (mock today, HTTP later).
 */

export type CategoryId = "food" | "beverage" | "shisha";

export interface MenuCategory {
  id: CategoryId;
  name: string;
  active: boolean;
}

/**
 * Shisha is priced by type, not by flavor: every Normal shisha costs the
 * Normal price, every Premium shisha the Premium price.
 */
export type ShishaTierId = "normal" | "premium";

export interface ShishaTier {
  id: ShishaTierId;
  /** "Normal", "Premium". */
  name: string;
  /** Price of one shisha of this type, in whole rupees. */
  price: number;
  updatedAt: string;
}

export interface MenuItem {
  id: string;
  categoryId: CategoryId;
  name: string;
  description?: string | null;
  /** Food and drinks: the item price. Shisha flavors: the current price of their type (read-only). */
  basePrice: number;
  /** Shisha flavors only: which type the flavor belongs to. */
  shishaTier?: ShishaTierId | null;
  /**
   * Food and drinks: the menu section, such as "Pizza" or "Shakes". Null for
   * shisha flavors and unsorted items. Older backends leave it out.
   */
  section: string | null;
  available: boolean;
  imageUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerWithStats extends Customer {
  /** Completed orders associated with this customer. */
  visits: number;
  /** Paid by this customer over all completed orders, service charges included. Older backends leave it out. */
  totalSpent?: number;
  lastVisitAt?: string;
}

export type OrderStatus = "running" | "completed" | "cancelled";
export type PaymentStatus = "unpaid" | "paid";
export type PaymentMethod = "cash" | "online";

export interface FlavorSelection {
  id: string;
  flavorId: string;
  flavorName: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  kind: "menu" | "shisha";
  category: CategoryId;
  /** Menu item reference (for food / beverages). */
  menuItemId?: string;
  /** Snapshot of the item name, or the configured shisha description. */
  name: string;
  basePrice: number;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  notes?: string;
  flavors?: FlavorSelection[];
  /** Normalised flavor-combination key, order independent. */
  comboKey?: string;
  /** Shisha lines only: the type the shisha was sold as. */
  shishaTier?: ShishaTierId | null;
  addedAt: string;
}

export interface Payment {
  id: string;
  orderId: string;
  amount: number;
  /** Amount handed over by the customer (cash change is amountReceived - amount). */
  amountReceived: number;
  method: PaymentMethod;
  status: "received";
  paidAt: string;
  actorId: string;
}

export interface Order {
  id: string;
  number: number;
  customerId?: string;
  customerName?: string;
  tableNumber?: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  /** YYYY-MM-DD, assigned at creation using the 04:00 cutoff. */
  businessDate: string;
  items: OrderItem[];
  payments: Payment[];
  /** Items only. */
  subtotal: number;
  /**
   * Added to the bill. Follows the order's subtotal until staff change or
   * remove it (`serviceChargeEdited`). Older backends leave both out.
   */
  serviceCharge?: number;
  serviceChargeEdited?: boolean;
  /** subtotal + serviceCharge. */
  total: number;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  createdBy: string;
}

export type AuditEventType =
  | "order.created"
  | "item.added"
  | "item.quantity_changed"
  | "item.removed"
  | "item.price_changed"
  | "payment.recorded"
  | "order.completed"
  | "order.cancelled"
  | "order.updated"
  | "order.discarded"
  | "order.service_charge_changed"
  | "customer.created"
  | "customer.updated"
  | "menu.created"
  | "menu.updated"
  | "menu.deleted"
  | "settings.updated"
  | "auth.signed_in"
  | "auth.signed_out"
  | "auth.password_changed"
  | "staff.created"
  | "staff.updated"
  | "staff.password_reset";

export interface AuditEvent {
  id: string;
  type: AuditEventType;
  entity: "order" | "customer" | "menu_item" | "shisha_tier" | "settings" | "staff";
  entityId: string;
  /** Human label such as "#1042" or a customer name. */
  entityLabel: string;
  actorId: string;
  actorName: string;
  at: string;
  prev?: string;
  next?: string;
  details?: string;
}

/** A person who can sign in. There is a single role in this release. */
export interface Staff {
  id: string;
  name: string;
  initials: string;
  /** Unique, lowercase sign-in name. */
  username: string;
  /** Inactive accounts cannot sign in; their history stays attributed. */
  active: boolean;
  createdAt: string;
  lastSignInAt?: string;
}

/* ---------- Auth ---------- */

export interface LoginInput {
  username: string;
  password: string;
  /** Longer-lived session on a trusted till (30 days instead of one shift). */
  remember?: boolean;
}

export interface AuthSession {
  /** Access token, sent as `Authorization: Bearer`. */
  token: string;
  expiresAt: string;
  tokenType?: "Bearer";
  /** Rotating refresh token from the live backend; the mock doesn't issue one. */
  refreshToken?: string | null;
  /** End of the session, however often it's refreshed. */
  refreshExpiresAt?: string | null;
  user: Staff;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export interface StaffInput {
  name: string;
  username: string;
  /** Required when creating; ignored on update (use reset password). */
  password?: string;
  active?: boolean;
}

/** A part of the restaurant and its tables, in the order staff see them. */
export interface TableArea {
  id: string;
  name: string;
  /** Table numbers or names, each used once in the area. Orders store "Inside 5". */
  tables: string[];
}

export interface Settings {
  businessName: string;
  timezone: string;
  /** Hour (0-23) at which a business day starts. */
  dayStartHour: number;
  currency: "PKR";
  /** Older backends leave it out; the app then uses DEFAULT_TABLE_AREAS. */
  tableAreas?: TableArea[];
}

/* ---------- Query / input shapes ---------- */

export interface DateRange {
  /** Inclusive business dates, YYYY-MM-DD. */
  from: string;
  to: string;
}

export interface OrderQuery {
  status?: OrderStatus | "all";
  search?: string;
  range?: DateRange;
  method?: PaymentMethod | "all";
}

export interface NewOrderInput {
  customerId?: string;
  newCustomerName?: string;
  tableNumber?: string;
}

/**
 * Change who an order is for. Leave a field out to keep it; send `null` to
 * clear it. The order must still have a customer or a table afterwards.
 */
export interface OrderDetailsInput {
  customerId?: string | null;
  /** Creates a new customer and links it (no duplicate check, by design). */
  newCustomerName?: string;
  tableNumber?: string | null;
}

export type AddItemInput =
  | { kind: "menu"; menuItemId: string; quantity: number; unitPrice?: number }
  /** 1 to 3 flavors, all of the same type. unitPrice defaults to that type's price. */
  | { kind: "shisha"; flavorIds: string[]; quantity: number; unitPrice?: number };

export interface CheckoutInput {
  method: PaymentMethod;
  amountReceived: number;
}

export interface MenuItemInput {
  categoryId: CategoryId;
  name: string;
  /** `null` clears it on update; leaving it out keeps the current value. */
  description?: string | null;
  basePrice: number;
  available: boolean;
  /** `null` clears it on update; leaving it out keeps the current value. */
  imageUrl?: string | null;
  /** Required for shisha flavors; their price comes from the type, so basePrice is ignored. */
  shishaTier?: ShishaTierId | null;
  /** Food and drinks: the menu section. `null` clears it. Ignored for shisha. */
  section?: string | null;
}

export interface AuditQuery {
  search?: string;
  type?: AuditEventType | "all";
  types?: AuditEventType[];
  range?: DateRange;
  orderId?: string;
}

/* ---------- Exports (designed files from the server) ---------- */

export type ExportReportId =
  | "summary"
  | "closing"
  | "daily-sales"
  | "monthly-revenue"
  | "item-sales"
  | "shisha"
  | "payments"
  | "adjustments"
  | "customers"
  | "orders"
  | "audit";

export type ExportFormat = "pdf" | "xlsx";

/** Filters for an export: a date range, one business date, or a list's filters. */
export interface ExportParams {
  range?: DateRange;
  businessDate?: string;
  status?: OrderStatus | "all";
  method?: PaymentMethod | "all";
  search?: string;
  types?: AuditEventType[];
}

export interface ExportFile {
  blob: Blob;
  fileName: string;
}

/* ---------- Report shapes ---------- */

export interface RankedEntry {
  key: string;
  label: string;
  quantity: number;
  sales: number;
}

export interface HourBucket {
  /** 0..23 offset from business-day start. */
  slot: number;
  hour: number;
  /** Money collected in this hour: completed orders by `completedAt`. */
  revenue: number;
  /** Orders started in this hour (`createdAt`), any status. */
  orders: number;
  /** Completed orders paid in this hour, the ones `revenue` comes from. */
  paidOrders: number;
}

export interface DaySeriesPoint {
  date: string;
  revenue: number;
  orders: number;
  cash: number;
  online: number;
}

export interface Totals {
  revenue: number;
  /** The part of `revenue` that is service charges, not items. Older backends leave it out. */
  serviceCharges?: number;
  cash: number;
  online: number;
  orders: number;
  completed: number;
  running: number;
  cancelled: number;
  averageOrderValue: number;
}

export interface DashboardData {
  businessDate: string;
  totals: Totals;
  previous: Totals;
  hourly: HourBucket[];
  popular: {
    food: RankedEntry[];
    beverage: RankedEntry[];
    /** Every shisha by its flavors as ordered, single or mixed ("Mint", "Mint + Paan"). Older backends leave it out. */
    shisha: RankedEntry[];
    flavors: RankedEntry[];
    combos: RankedEntry[];
  };
  runningOrders: Order[];
}

export interface PriceAdjustment {
  orderId: string;
  orderNumber: number;
  businessDate: string;
  itemName: string;
  quantity: number;
  basePrice: number;
  unitPrice: number;
  /** (unit - base) * qty. Negative means a reduction. */
  difference: number;
  status: OrderStatus;
}

export interface CustomerReport {
  totalRegistered: number;
  newInPeriod: number;
  repeatInPeriod: number;
  visitsInPeriod: number;
  frequent: (CustomerWithStats & { periodVisits: number })[];
}

export interface RangeReport {
  range: DateRange;
  totals: Totals;
  series: DaySeriesPoint[];
  items: { food: RankedEntry[]; beverage: RankedEntry[]; shisha: RankedEntry[] };
  flavors: RankedEntry[];
  combos: RankedEntry[];
  adjustments: PriceAdjustment[];
  customers: CustomerReport;
}

export interface ClosingReport {
  businessDate: string;
  startsAt: string;
  endsAt: string;
  totals: Totals;
  quantities: { food: number; beverage: number; shisha: number };
  items: { food: RankedEntry[]; beverage: RankedEntry[]; shisha: RankedEntry[] };
  flavors: RankedEntry[];
  combos: RankedEntry[];
  adjustments: PriceAdjustment[];
  runningOrders: Order[];
}
