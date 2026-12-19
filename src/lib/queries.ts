"use client";

import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "./api";
import { clearToken, hasSession, setToken } from "./auth-token";
import { setClock } from "./business-day";
import type {
  AddItemInput,
  AuditQuery,
  ChangePasswordInput,
  CheckoutInput,
  DateRange,
  LoginInput,
  MenuItemInput,
  NewOrderInput,
  Order,
  OrderDetailsInput,
  OrderQuery,
  Settings,
  ShishaTierId,
  StaffInput,
} from "./types";

export const qk = {
  me: ["me"] as const,
  staff: ["staff"] as const,
  settings: ["settings"] as const,
  menu: ["menu"] as const,
  categories: ["categories"] as const,
  shishaTiers: ["shisha-tiers"] as const,
  customers: (search = "") => ["customers", search] as const,
  orders: (q: OrderQuery) => ["orders", q] as const,
  order: (id: string) => ["order", id] as const,
  dashboard: (date: string) => ["dashboard", date] as const,
  range: (r: DateRange) => ["report", r.from, r.to] as const,
  closing: (date: string) => ["closing", date] as const,
  audit: (q: AuditQuery) => ["audit", q] as const,
};

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
/** HTTP-ish status carried by both ApiError (mock) and HttpError (live). */
export const statusOf = (e: unknown) => (e as { status?: number } | null)?.status;
/** 401s are handled once by the auth gate, so they never toast here. */
export const onError = (e: unknown) => {
  if (statusOf(e) !== 401) toast.error(errorMessage(e));
};

/** Everything derived from orders goes stale when an order changes. */
function invalidateOrderData(qc: QueryClient) {
  for (const key of ["orders", "dashboard", "report", "closing", "audit", "customers"])
    qc.invalidateQueries({ queryKey: [key] });
}

/* ---------- auth & staff ---------- */

/** Signed-in user. Disabled (and null) when there is no session on this device. */
export function useMe() {
  const hasToken = typeof window !== "undefined" && hasSession();
  return useQuery({
    queryKey: qk.me,
    queryFn: api.auth.me,
    enabled: hasToken,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

/** Errors are shown inline on the sign-in form, not as toasts. */
export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => api.auth.login(input),
    onSuccess: (s, input) => {
      setToken(
        { token: s.token, expiresAt: s.expiresAt, refreshToken: s.refreshToken, refreshExpiresAt: s.refreshExpiresAt },
        !!input.remember,
      );
      qc.clear();
      qc.setQueryData(qk.me, s.user);
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.auth.logout().catch(() => undefined),
    onSettled: () => {
      clearToken();
      qc.clear();
    },
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (input: ChangePasswordInput) => api.auth.changePassword(input),
    onSuccess: () => toast.success("Password changed"),
  });
}

export const useStaff = () => useQuery({ queryKey: qk.staff, queryFn: api.staff.list, staleTime: 60_000 });

export function useSaveStaff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: Partial<StaffInput> }) =>
      id ? api.staff.update(id, input) : api.staff.create(input as StaffInput),
    onSuccess: (s) => {
      qc.invalidateQueries({ queryKey: qk.staff });
      qc.invalidateQueries({ queryKey: ["audit"] });
      const me = qc.getQueryData<{ id: string }>(qk.me);
      if (me?.id === s.id) qc.setQueryData(qk.me, s);
    },
  });
}

export function useResetStaffPassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, password }: { id: string; password: string }) => api.staff.resetPassword(id, password),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["audit"] }),
  });
}

/* ---------- settings ---------- */

export function useSettings() {
  return useQuery({
    queryKey: qk.settings,
    queryFn: async () => {
      const s = await api.settings.get();
      setClock({ tz: s.timezone, startHour: s.dayStartHour });
      return s;
    },
    staleTime: Infinity,
  });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<Settings>) => api.settings.update(patch),
    onSuccess: (s) => {
      setClock({ tz: s.timezone, startHour: s.dayStartHour });
      qc.setQueryData(qk.settings, s);
      qc.invalidateQueries();
    },
    onError,
  });
}

export function useResetDemo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => api.settings.resetDemoData?.(),
    onSuccess: () => {
      qc.invalidateQueries();
      toast.success("Demo data restored");
    },
    onError,
  });
}

/* ---------- menu ---------- */

export const useMenu = () => useQuery({ queryKey: qk.menu, queryFn: api.menu.list, staleTime: 60_000 });
export const useCategories = () =>
  useQuery({ queryKey: qk.categories, queryFn: api.menu.categories, staleTime: Infinity });

export const useShishaTiers = () => useQuery({ queryKey: qk.shishaTiers, queryFn: api.menu.shishaTiers, staleTime: 60_000 });

export function useSaveShishaTier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: ShishaTierId; patch: { name?: string; price?: number } }) => api.menu.updateShishaTier(id, patch),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.shishaTiers });
      qc.invalidateQueries({ queryKey: qk.menu });
      qc.invalidateQueries({ queryKey: ["audit"] });
    },
    onError,
  });
}

export function useSaveMenuItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: MenuItemInput }) =>
      id ? api.menu.update(id, input) : api.menu.create(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.menu });
      qc.invalidateQueries({ queryKey: ["audit"] });
    },
    onError,
  });
}

export function useToggleAvailability() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, available }: { id: string; available: boolean }) => api.menu.update(id, { available }),
    onMutate: async ({ id, available }) => {
      await qc.cancelQueries({ queryKey: qk.menu });
      const prev = qc.getQueryData<Awaited<ReturnType<typeof api.menu.list>>>(qk.menu);
      qc.setQueryData(qk.menu, prev?.map((m) => (m.id === id ? { ...m, available } : m)));
      return { prev };
    },
    onError: (e, _v, ctx) => {
      qc.setQueryData(qk.menu, ctx?.prev);
      onError(e);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: qk.menu });
      qc.invalidateQueries({ queryKey: ["audit"] });
    },
  });
}

/* ---------- customers ---------- */

export const useCustomers = (search = "") =>
  useQuery({
    queryKey: qk.customers(search),
    queryFn: () => api.customers.list(search),
    placeholderData: keepPreviousData,
  });

export function useSaveCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }: { id?: string; name: string }) =>
      id ? api.customers.update(id, name) : api.customers.create(name),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["audit"] });
      qc.invalidateQueries({ queryKey: ["orders"] });
    },
    onError,
  });
}

/* ---------- orders ---------- */

export const useOrders = (q: OrderQuery) =>
  useQuery({ queryKey: qk.orders(q), queryFn: () => api.orders.list(q), placeholderData: keepPreviousData });

export const useOrder = (id: string) =>
  useQuery({ queryKey: qk.order(id), queryFn: () => api.orders.get(id), retry: false });

export function useCreateOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewOrderInput) => api.orders.create(input),
    onSuccess: (o) => {
      qc.setQueryData(qk.order(o.id), o);
      invalidateOrderData(qc);
    },
    onError,
  });
}

/**
 * Saves a new order together with its first item, so an order is never
 * stored empty. If the item fails after the order was created, the error
 * carries `orderId` so the caller can open that order.
 */
export function useStartOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ order, item }: { order: NewOrderInput; item: AddItemInput }) => {
      const created = await api.orders.create(order);
      qc.setQueryData(qk.order(created.id), created);
      try {
        return await api.orders.addItem(created.id, item);
      } catch (e) {
        throw Object.assign(e instanceof Error ? e : new Error(String(e)), { orderId: created.id });
      }
    },
    onSuccess: (o) => qc.setQueryData(qk.order(o.id), o),
    onSettled: () => invalidateOrderData(qc),
    onError,
  });
}

/** Removes a running order that has no items; it is not recorded as cancelled. */
export function useDiscardOrder(orderId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.orders.discard(orderId),
    onSuccess: () => {
      // Not refetched now: the page is leaving, and the order is gone (404).
      qc.invalidateQueries({ queryKey: qk.order(orderId), refetchType: "none" });
      invalidateOrderData(qc);
    },
    onError,
  });
}

type OrderAction =
  | { type: "details"; input: OrderDetailsInput }
  | { type: "add"; input: AddItemInput }
  | { type: "qty"; lineId: string; quantity: number }
  | { type: "price"; lineId: string; unitPrice: number }
  | { type: "remove"; lineId: string }
  | { type: "checkout"; input: CheckoutInput }
  | { type: "cancel"; reason?: string };

/** One mutation for every change to an order; the server returns the fresh order. */
export function useOrderAction(orderId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: OrderAction): Promise<Order> => {
      switch (a.type) {
        case "details":
          return api.orders.update(orderId, a.input);
        case "add":
          return api.orders.addItem(orderId, a.input);
        case "qty":
          return api.orders.setQuantity(orderId, a.lineId, a.quantity);
        case "price":
          return api.orders.setPrice(orderId, a.lineId, a.unitPrice);
        case "remove":
          return api.orders.removeItem(orderId, a.lineId);
        case "checkout":
          return api.orders.checkout(orderId, a.input);
        case "cancel":
          return api.orders.cancel(orderId, a.reason);
      }
    },
    onSuccess: (o) => {
      qc.setQueryData(qk.order(o.id), o);
      invalidateOrderData(qc);
    },
    onError,
  });
}

/* ---------- reports & audit ---------- */

export const useDashboard = (date: string) =>
  useQuery({
    queryKey: qk.dashboard(date),
    queryFn: () => api.reports.dashboard(date),
    enabled: !!date,
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });

export const useRangeReport = (r?: DateRange) =>
  useQuery({
    queryKey: qk.range(r ?? { from: "", to: "" }),
    queryFn: () => api.reports.range(r!),
    enabled: !!r,
    placeholderData: keepPreviousData,
  });

export const useClosing = (date?: string) =>
  useQuery({
    queryKey: qk.closing(date ?? ""),
    queryFn: () => api.reports.closing(date!),
    enabled: !!date,
    placeholderData: keepPreviousData,
  });

export const useAudit = (q: AuditQuery) =>
  useInfiniteQuery({
    queryKey: qk.audit(q),
    queryFn: ({ pageParam }) => api.audit.list(q, pageParam, 60),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((s, p) => s + p.items.length, 0);
      return loaded < last.total ? loaded : undefined;
    },
    placeholderData: keepPreviousData,
  });
