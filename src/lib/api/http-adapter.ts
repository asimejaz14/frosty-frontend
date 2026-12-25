import { getRefreshToken, getToken, notifySessionExpired, replaceSession, type StoredSession } from "../auth-token";
import type { PosApi } from "./index";

/**
 * HTTP adapter for the live backend (see the backend's API_DOCS.md).
 * Every response is JSON in the shapes from `src/lib/types.ts`.
 *
 * Sessions: the access token is sent as a bearer token. When it has expired,
 * or any call gets a 401, the refresh token is exchanged once for a new pair
 * (one refresh at a time, shared by all waiting calls) and the call is retried.
 *
 * Double submits: creating an order, adding an item and checking out send an
 * Idempotency-Key. If the connection drops or the server is briefly
 * unavailable, the call is retried with the same key, so the server never
 * records it twice.
 */
const BASE = (process.env.NEXT_PUBLIC_API_URL ?? "/api").replace(/\/+$/, "");

export class HttpError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
  }
}

const OFFLINE = "Can't reach the server. Check the connection and try again.";
/** Waits before each retry of an idempotent call (Render can take a while to wake). */
const RETRY_DELAYS = [1000, 3000];
const RETRY_STATUSES = new Set([502, 503, 504]);
const PUBLIC_PATHS = new Set(["/auth/login", "/auth/refresh"]);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function newKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

async function toError(res: Response) {
  let message = res.statusText || "Something went wrong";
  let code: string | undefined;
  try {
    const data = await res.json();
    message = data.message ?? message;
    code = data.code;
  } catch {
    /* non-JSON error body */
  }
  return new HttpError(message, res.status, code);
}

export const sessionFields = (s: StoredSession): StoredSession => ({
  token: s.token,
  expiresAt: s.expiresAt,
  refreshToken: s.refreshToken ?? null,
  refreshExpiresAt: s.refreshExpiresAt ?? null,
});

let refreshing: Promise<boolean> | null = null;

/**
 * Exchanges the refresh token for a new session. Resolves false when the
 * session can't be restored (no refresh token, or the server refused it).
 * Throws on network failure, so a dropped connection doesn't sign anyone out.
 */
function refreshSession(failedToken: string | null): Promise<boolean> {
  // Another call (or another tab) may already have refreshed.
  const current = getToken();
  if (current && current !== failedToken) return Promise.resolve(true);
  refreshing ??= (async () => {
    const refreshToken = getRefreshToken();
    if (!refreshToken) return false;
    let res: Response;
    try {
      res = await fetch(BASE + "/auth/refresh", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      throw new HttpError(OFFLINE, 0);
    }
    if (res.status === 401 || res.status === 403) return false;
    if (!res.ok) throw await toError(res);
    replaceSession(sessionFields(await res.json()));
    return true;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

interface RequestOptions {
  query?: Record<string, unknown>;
  /** Send an Idempotency-Key and retry safely on network or gateway failures. */
  idempotent?: boolean;
  /** Return the body as a file (`{ blob, fileName }`) instead of JSON. */
  file?: boolean;
}

/** File name from `Content-Disposition` (RFC 5987 `filename*` first). */
function fileNameOf(res: Response, fallback: string) {
  const cd = res.headers.get("Content-Disposition") ?? "";
  const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  if (star) return decodeURIComponent(star[1]);
  const plain = /filename="?([^";]+)"?/i.exec(cd);
  return plain?.[1] ?? fallback;
}

async function request<T>(method: string, path: string, body?: unknown, opts: RequestOptions = {}): Promise<T> {
  const url = new URL(BASE + path, typeof window === "undefined" ? "http://localhost" : window.location.origin);
  if (opts.query)
    for (const [k, v] of Object.entries(opts.query)) {
      if (v === undefined || v === null || v === "") continue;
      url.searchParams.set(k, typeof v === "object" ? JSON.stringify(v) : String(v));
    }
  const isPublic = PUBLIC_PATHS.has(path);
  const idempotencyKey = opts.idempotent ? newKey() : undefined;

  // The access token has expired but the session hasn't: renew before calling.
  if (!isPublic && !getToken() && getRefreshToken()) await refreshSession(null);

  let refreshed = false;
  let retries = 0;
  for (;;) {
    const headers: Record<string, string> = { Accept: opts.file ? "*/*" : "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const token = isPublic ? null : getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

    let res: Response;
    try {
      res = await fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    } catch {
      if (idempotencyKey && retries < RETRY_DELAYS.length) {
        await sleep(RETRY_DELAYS[retries++]);
        continue;
      }
      throw new HttpError(OFFLINE, 0);
    }

    if (res.status === 401 && !isPublic) {
      if (!refreshed && (await refreshSession(token))) {
        refreshed = true;
        continue;
      }
      // Session is gone: return to the sign-in screen.
      notifySessionExpired();
    }
    if (idempotencyKey && RETRY_STATUSES.has(res.status) && retries < RETRY_DELAYS.length) {
      await sleep(RETRY_DELAYS[retries++]);
      continue;
    }
    if (!res.ok) throw await toError(res);
    if (opts.file) return { blob: await res.blob(), fileName: fileNameOf(res, path.split("/").pop() ?? "export") } as T;
    return res.status === 204 ? (undefined as T) : res.json();
  }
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
    remove: (id) =>
      request<void>("DELETE", `/menu/items/${id}`).catch((e) => {
        // 405: a server without the delete endpoint yet (docs/backend-request.md, request 8).
        if (e instanceof HttpError && e.status === 405)
          throw new HttpError("The server can't delete menu items yet. Mark the item unavailable instead.", 405, e.code);
        throw e;
      }),
    shishaTiers: () => request("GET", "/menu/shisha-tiers"),
    updateShishaTier: (id, patch) => request("PATCH", `/menu/shisha-tiers/${id}`, patch),
  },
  customers: {
    list: (search) => request("GET", "/customers", undefined, { query: { search } }),
    create: (name) => request("POST", "/customers", { name }),
    update: (id, name) => request("PATCH", `/customers/${id}`, { name }),
  },
  orders: {
    list: (q = {}) =>
      request("GET", "/orders", undefined, {
        query: { status: q.status, search: q.search, method: q.method, from: q.range?.from, to: q.range?.to },
      }),
    get: (id) => request("GET", `/orders/${id}`),
    create: (input) => request("POST", "/orders", input, { idempotent: true }),
    update: (id, input) => request("PATCH", `/orders/${id}`, input),
    discard: (id) => request("DELETE", `/orders/${id}`),
    addItem: (id, input) => request("POST", `/orders/${id}/items`, input, { idempotent: true }),
    setQuantity: (id, line, quantity) => request("PATCH", `/orders/${id}/items/${line}`, { quantity }),
    setPrice: (id, line, unitPrice) => request("PATCH", `/orders/${id}/items/${line}`, { unitPrice }),
    setServiceCharge: (id, serviceCharge) => request("PATCH", `/orders/${id}`, { serviceCharge }),
    removeItem: (id, line, reason) => request("DELETE", `/orders/${id}/items/${line}`, reason ? { reason } : undefined),
    checkout: (id, input) => request("POST", `/orders/${id}/checkout`, input, { idempotent: true }),
    cancel: (id, reason) => request("POST", `/orders/${id}/cancel`, { reason }),
  },
  audit: {
    list: (q, offset = 0, limit = 60) =>
      request("GET", "/audit", undefined, {
        query: { search: q.search, type: q.type, types: q.types?.join(","), orderId: q.orderId, from: q.range?.from, to: q.range?.to, offset, limit },
      }),
  },
  reports: {
    dashboard: (businessDate) => request("GET", "/reports/dashboard", undefined, { query: { businessDate } }),
    range: (r) => request("GET", "/reports/range", undefined, { query: { from: r.from, to: r.to } }),
    closing: (businessDate) => request("GET", "/reports/closing", undefined, { query: { businessDate } }),
  },
  exports: {
    file: (report, format, p) =>
      request("GET", `/exports/${report}`, undefined, {
        file: true,
        query: {
          format,
          from: p.range?.from,
          to: p.range?.to,
          businessDate: p.businessDate,
          status: p.status,
          method: p.method,
          search: p.search,
          types: p.types?.join(","),
        },
      }),
  },
};
