import { getToken, notifySessionExpired } from "../auth-token";
import type { PosApi } from "./index";

/**
 * HTTP adapter for the real backend. The routes below are the proposed
 * contract; adjust paths here once the backend publishes its spec. Every
 * response is expected to be JSON in the shapes from `src/lib/types.ts`.
 */
const BASE = process.env.NEXT_PUBLIC_API_URL ?? "/api";

export class HttpError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown, query?: Record<string, unknown>): Promise<T> {
  const url = new URL(BASE + path, typeof window === "undefined" ? "http://localhost" : window.location.origin);
  if (query)
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined || v === null || v === "") continue;
      url.searchParams.set(k, typeof v === "object" ? JSON.stringify(v) : String(v));
    }
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body) headers["Content-Type"] = "application/json";
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  // Any 401 outside sign-in means the session is gone: return to the sign-in screen.
  if (res.status === 401 && path !== "/auth/login") notifySessionExpired();
  if (!res.ok) {
    let message = res.statusText;
    try {
      const data = await res.json();
      message = data.message ?? message;
    } catch {
      /* non-JSON error body */
    }
    throw new HttpError(message, res.status);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const httpAdapter: PosApi = {
  auth: {
    login: (input) => request("POST", "/auth/login", input),
    logout: () => request("POST", "/auth/logout"),
    me: () => request("GET", "/auth/me"),
    changePassword: (input) => request("POST", "/auth/change-password", input),
  },
  staff: {
    list: () => request("GET", "/staff"),
    create: (input) => request("POST", "/staff", input),
    update: (id, patch) => request("PATCH", `/staff/${id}`, patch),
    resetPassword: (id, password) => request("POST", `/staff/${id}/reset-password`, { password }),
  },
  settings: {
    get: () => request("GET", "/settings"),
    update: (patch) => request("PATCH", "/settings", patch),
  },
  menu: {
    categories: () => request("GET", "/menu/categories"),
    list: () => request("GET", "/menu/items"),
    create: (input) => request("POST", "/menu/items", input),
    update: (id, patch) => request("PATCH", `/menu/items/${id}`, patch),
  },
  customers: {
    list: (search) => request("GET", "/customers", undefined, { search }),
    create: (name) => request("POST", "/customers", { name }),
    update: (id, name) => request("PATCH", `/customers/${id}`, { name }),
  },
  orders: {
    list: (q = {}) =>
      request("GET", "/orders", undefined, {
        status: q.status, search: q.search, method: q.method, from: q.range?.from, to: q.range?.to,
      }),
    get: (id) => request("GET", `/orders/${id}`),
    create: (input) => request("POST", "/orders", input),
    addItem: (id, input) => request("POST", `/orders/${id}/items`, input),
    setQuantity: (id, line, quantity) => request("PATCH", `/orders/${id}/items/${line}`, { quantity }),
    setPrice: (id, line, unitPrice) => request("PATCH", `/orders/${id}/items/${line}`, { unitPrice }),
    removeItem: (id, line, reason) => request("DELETE", `/orders/${id}/items/${line}`, reason ? { reason } : undefined),
    checkout: (id, input) => request("POST", `/orders/${id}/checkout`, input),
    cancel: (id, reason) => request("POST", `/orders/${id}/cancel`, { reason }),
  },
  audit: {
    list: (q, offset = 0, limit = 60) =>
      request("GET", "/audit", undefined, {
        search: q.search, type: q.type, types: q.types?.join(","), orderId: q.orderId, from: q.range?.from, to: q.range?.to, offset, limit,
      }),
  },
  reports: {
    dashboard: (businessDate) => request("GET", "/reports/dashboard", undefined, { businessDate }),
    range: (r) => request("GET", "/reports/range", undefined, { from: r.from, to: r.to }),
    closing: (businessDate) => request("GET", "/reports/closing", undefined, { businessDate }),
  },
};
