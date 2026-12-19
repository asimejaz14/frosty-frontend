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

export interface MenuItem {
  id: string;
  categoryId: CategoryId;
  name: string;
  description?: string | null;
  basePrice: number;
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
  subtotal: number;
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
  | "customer.created"
  | "customer.updated"
  | "menu.created"
  | "menu.updated"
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
  entity: "order" | "customer" | "menu_item" | "settings" | "staff";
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

export interface Settings {
  businessName: string;
  timezone: string;
  /** Hour (0-23) at which a business day starts. */
  dayStartHour: number;
  currency: "PKR";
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

export type AddItemInput =
  | { kind: "menu"; menuItemId: string; quantity: number; unitPrice?: number }
  | { kind: "shisha"; flavorIds: string[]; quantity: number; unitPrice: number };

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
}

export interface AuditQuery {
  search?: string;
  type?: AuditEventType | "all";
  types?: AuditEventType[];
  range?: DateRange;
  orderId?: string;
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
  revenue: number;
  orders: number;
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
