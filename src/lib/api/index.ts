/**
 * API boundary for the whole app.
 *
 * Components never touch the mock directly; they use the hooks in
 * `src/lib/queries.ts`, which call `api`. To go live, set
 * NEXT_PUBLIC_API_MODE=http and NEXT_PUBLIC_API_URL=https://... and make
 * sure the backend implements the routes in `http-adapter.ts`.
 * On a live build, Settings can switch this device to demo data (`demo.ts`).
 */
import type {
  AddItemInput,
  AuditEvent,
  AuditQuery,
  AuthSession,
  CategoryId,
  ChangePasswordInput,
  CheckoutInput,
  ClosingReport,
  Customer,
  CustomerWithStats,
  DashboardData,
  DateRange,
  ExportFile,
  ExportFormat,
  ExportParams,
  ExportReportId,
  MenuCategory,
  MenuItem,
  MenuItemInput,
  NewOrderInput,
  Order,
  OrderDetailsInput,
  OrderQuery,
  LoginInput,
  RangeReport,
  Settings,
  ShishaTier,
  ShishaTierId,
  Staff,
  StaffInput,
} from "../types";
import { DEMO } from "../demo";
import { httpAdapter } from "./http-adapter";
import { mockAdapter } from "./mock-adapter";

export interface PosApi {
  auth: {
    /** Public. Exchanges credentials for a bearer token. */
    login(input: LoginInput): Promise<AuthSession>;
    /** Revokes the current token. */
    logout(): Promise<void>;
    /** The signed-in user; 401 when the token is missing, expired or revoked. */
    me(): Promise<Staff>;
    changePassword(input: ChangePasswordInput): Promise<void>;
  };
  staff: {
    list(): Promise<Staff[]>;
    create(input: StaffInput): Promise<Staff>;
    update(id: string, patch: Partial<StaffInput>): Promise<Staff>;
    resetPassword(id: string, password: string): Promise<void>;
  };
  settings: {
    get(): Promise<Settings>;
    update(patch: Partial<Settings>): Promise<Settings>;
    resetDemoData?(): Promise<void>;
  };
  menu: {
    categories(): Promise<MenuCategory[]>;
    list(): Promise<MenuItem[]>;
    create(input: MenuItemInput): Promise<MenuItem>;
    update(id: string, patch: Partial<MenuItemInput>): Promise<MenuItem>;
    /** Take an item off the menu for good. Past orders keep it. */
    remove(id: string): Promise<void>;
    /** Shisha types (Normal, Premium) and the price of one shisha of each. */
    shishaTiers(): Promise<ShishaTier[]>;
    updateShishaTier(id: ShishaTierId, patch: { name?: string; price?: number }): Promise<ShishaTier>;
  };
  customers: {
    list(search?: string): Promise<CustomerWithStats[]>;
    create(name: string): Promise<Customer>;
    update(id: string, name: string): Promise<Customer>;
  };
  orders: {
    list(q?: OrderQuery): Promise<Order[]>;
    get(id: string): Promise<Order>;
    create(input: NewOrderInput): Promise<Order>;
    /** Set or change the customer and table of a running order. */
    update(orderId: string, input: OrderDetailsInput): Promise<Order>;
    /** Remove a running order that has no items. It is not recorded as cancelled. */
    discard(orderId: string): Promise<void>;
    addItem(orderId: string, input: AddItemInput): Promise<Order>;
    setQuantity(orderId: string, lineId: string, quantity: number): Promise<Order>;
    setPrice(orderId: string, lineId: string, unitPrice: number): Promise<Order>;
    /** Change the service charge of a running order: 0 removes it, null goes back to the usual one. */
    setServiceCharge(orderId: string, amount: number | null): Promise<Order>;
    removeItem(orderId: string, lineId: string, reason?: string): Promise<Order>;
    checkout(orderId: string, input: CheckoutInput): Promise<Order>;
    cancel(orderId: string, reason?: string): Promise<Order>;
  };
  audit: {
    list(q: AuditQuery, offset?: number, limit?: number): Promise<{ items: AuditEvent[]; total: number }>;
  };
  reports: {
    dashboard(businessDate: string): Promise<DashboardData>;
    range(range: DateRange): Promise<RangeReport>;
    closing(businessDate: string): Promise<ClosingReport>;
  };
  exports: {
    /** A designed PDF or Excel file built by the server (`GET /exports/:report`). */
    file(report: ExportReportId, format: ExportFormat, params: ExportParams): Promise<ExportFile>;
  };
}

export type { CategoryId };

export const api: PosApi = DEMO ? mockAdapter : httpAdapter;
