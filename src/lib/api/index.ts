/**
 * API boundary for the whole app.
 *
 * Components never touch the mock directly; they use the hooks in
 * `src/lib/queries.ts`, which call `api`. To go live, set
 * NEXT_PUBLIC_API_MODE=http and NEXT_PUBLIC_API_URL=https://... and make
 * sure the backend implements the routes in `http-adapter.ts`.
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
  MenuCategory,
  MenuItem,
  MenuItemInput,
  NewOrderInput,
  Order,
  OrderQuery,
  LoginInput,
  RangeReport,
  Settings,
  Staff,
  StaffInput,
} from "../types";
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
    addItem(orderId: string, input: AddItemInput): Promise<Order>;
    setQuantity(orderId: string, lineId: string, quantity: number): Promise<Order>;
    setPrice(orderId: string, lineId: string, unitPrice: number): Promise<Order>;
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
}

export type { CategoryId };

export const API_MODE = process.env.NEXT_PUBLIC_API_MODE === "http" ? "http" : "mock";

export const api: PosApi = API_MODE === "http" ? httpAdapter : mockAdapter;
