import { getToken, notifySessionExpired } from "../auth-token";
import * as server from "../mock/server";
import type { PosApi } from "./index";

/**
 * Wraps the synchronous mock in promises with a small, realistic latency
 * and deep clones, so UI code behaves exactly as it will against HTTP
 * (no shared mutable references, loading states visible).
 */
const LATENCY = { min: 90, max: 220 };

/** Every call is authenticated with the stored token, like the real API. */
function call<T>(fn: () => T, { auth = true } = {}): Promise<T> {
  const wait = LATENCY.min + Math.random() * (LATENCY.max - LATENCY.min);
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      try {
        if (auth) server.auth.authenticate(getToken());
        resolve(structuredClone(fn()));
      } catch (e) {
        if (auth && e instanceof server.ApiError && e.status === 401) notifySessionExpired();
        reject(e);
      }
    }, wait);
  });
}

export const mockAdapter: PosApi = {
  auth: {
    login: ({ username, password, remember }) => call(() => server.auth.login(username, password, remember), { auth: false }),
    logout: () => call(() => server.auth.logout(getToken()), { auth: false }),
    me: () => call(() => server.auth.me()),
    changePassword: ({ currentPassword, newPassword }) => call(() => server.auth.changePassword(currentPassword, newPassword)),
  },
  staff: {
    list: () => call(() => server.staff.list()),
    create: (input) => call(() => server.staff.create(input)),
    update: (id, patch) => call(() => server.staff.update(id, patch)),
    resetPassword: (id, password) => call(() => server.staff.resetPassword(id, password)),
  },
  settings: {
    get: () => call(() => server.settings.get()),
    update: (patch) => call(() => server.settings.update(patch)),
    resetDemoData: () => call(() => server.settings.reset()),
  },
  menu: {
    categories: () => call(() => server.menu.categories()),
    list: () => call(() => server.menu.list()),
    create: (input) => call(() => server.menu.create(input)),
    update: (id, patch) => call(() => server.menu.update(id, patch)),
    remove: (id) => call(() => server.menu.remove(id)),
    shishaTiers: () => call(() => server.menu.shishaTiers()),
    updateShishaTier: (id, patch) => call(() => server.menu.updateShishaTier(id, patch)),
  },
  customers: {
    list: (search) => call(() => server.customers.list(search)),
    create: (name) => call(() => server.customers.create(name)),
    update: (id, name) => call(() => server.customers.update(id, name)),
  },
  orders: {
    list: (q) => call(() => server.orders.list(q)),
    get: (id) => call(() => server.orders.get(id)),
    create: (input) => call(() => server.orders.create(input)),
    update: (id, input) => call(() => server.orders.update(id, input)),
    discard: (id) => call(() => server.orders.discard(id)),
    addItem: (id, input) => call(() => server.orders.addItem(id, input)),
    setQuantity: (id, line, qty) => call(() => server.orders.setQuantity(id, line, qty)),
    setPrice: (id, line, price) => call(() => server.orders.setPrice(id, line, price)),
    setServiceCharge: (id, amount) => call(() => server.orders.setServiceCharge(id, amount)),
    removeItem: (id, line, reason) => call(() => server.orders.removeItem(id, line, reason)),
    checkout: (id, input) => call(() => server.orders.checkout(id, input)),
    cancel: (id, reason) => call(() => server.orders.cancel(id, reason)),
  },
  audit: {
    list: (q, offset, limit) => call(() => server.auditLog.list(q, offset, limit)),
  },
  reports: {
    dashboard: (d) => call(() => server.reports.dashboard(d)),
    range: (r) => call(() => server.reports.range(r)),
    closing: (d) => call(() => server.reports.closing(d)),
  },
  exports: {
    // The real files are designed by the backend; the demo builds simpler ones in the browser.
    file: async (report, format, params) => {
      const { buildDemoExport } = await import("../mock/exports");
      return buildDemoExport(await call(() => server.exportSource(report, params)), report, format, params);
    },
  },
};
