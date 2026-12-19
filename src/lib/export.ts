/**
 * CSV / XLSX export. Every report export goes through `exportTable`, and
 * the report builders below read through the API so exports always match
 * the filters and business-date rules the user is looking at.
 */
import { api } from "./api";
import { businessDayBounds } from "./business-day";
import { formatFullDateTime } from "./format";
import type { AuditQuery, DateRange, OrderQuery } from "./types";

export type ExportFormat = "csv" | "xlsx";
type Cell = string | number | null | undefined;

export interface ExportColumn<T> {
  header: string;
  width?: number;
  value: (row: T) => Cell;
}

export interface ExportTable<T> {
  fileName: string;
  sheet: string;
  columns: ExportColumn<T>[];
  rows: T[];
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const csvEscape = (v: Cell) => {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function exportTable<T>(table: ExportTable<T>, format: ExportFormat) {
  if (format === "csv") {
    const lines = [
      table.columns.map((c) => csvEscape(c.header)).join(","),
      ...table.rows.map((r) => table.columns.map((c) => csvEscape(c.value(r))).join(",")),
    ];
    // BOM so Excel opens UTF-8 (names, "×") correctly.
    download(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }), `${table.fileName}.csv`);
    return;
  }
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const header = table.columns.map((c) => ({ value: c.header, fontWeight: "bold" as const }));
  const body = table.rows.map((r) =>
    table.columns.map((c) => {
      const v = c.value(r);
      if (v === null || v === undefined || v === "") return null;
      return typeof v === "number" ? { value: v, type: Number } : { value: String(v), type: String };
    }),
  );
  type Rows = Parameters<typeof writeXlsxFile>[0] & import("write-excel-file/browser").Row[];
  const blob = await writeXlsxFile([header, ...body] as Rows, {
    sheet: table.sheet.slice(0, 31),
    columns: table.columns.map((c) => ({ width: c.width ?? 16 })),
    stickyRowsCount: 1,
    worker: false,
  } as import("write-excel-file/browser").SheetOptions<import("write-excel-file/browser").FileContent>).toBlob();
  download(blob, `${table.fileName}.xlsx`);
}

/* ------------------------------------------------------------------ */
/* Report catalogue (PRD 14)                                           */
/* ------------------------------------------------------------------ */

const stamp = (r: DateRange) => (r.from === r.to ? r.from : `${r.from}_to_${r.to}`);
const money = (n: number) => Math.round(n);

export function ordersTable(orders: Awaited<ReturnType<typeof api.orders.list>>, name: string, sheet = "Orders") {
  return {
    fileName: name,
    sheet,
    columns: [
      { header: "Order", width: 9, value: (o) => o.number },
      { header: "Business date", width: 13, value: (o) => o.businessDate },
      { header: "Created", width: 22, value: (o) => formatFullDateTime(o.createdAt) },
      { header: "Customer", width: 20, value: (o) => o.customerName },
      { header: "Table", width: 8, value: (o) => o.tableNumber },
      { header: "Status", width: 11, value: (o) => o.status },
      { header: "Payment status", width: 14, value: (o) => o.paymentStatus },
      { header: "Payment method", width: 14, value: (o) => o.payments[0]?.method },
      { header: "Items", width: 48, value: (o) => o.items.map((i) => `${i.quantity} x ${i.kind === "shisha" ? `Shisha (${i.name})` : i.name}`).join("; ") },
      { header: "Subtotal (PKR)", width: 14, value: (o) => money(o.subtotal) },
      { header: "Total (PKR)", width: 13, value: (o) => money(o.total) },
      { header: "Completed", width: 22, value: (o) => (o.completedAt ? formatFullDateTime(o.completedAt) : "") },
      { header: "Cancelled", width: 22, value: (o) => (o.cancelledAt ? formatFullDateTime(o.cancelledAt) : "") },
      { header: "Cancellation reason", width: 28, value: (o) => o.cancellationReason },
    ],
    rows: orders,
  } satisfies ExportTable<(typeof orders)[number]>;
}

export interface ReportDef {
  id: string;
  title: string;
  description: string;
  build: (range: DateRange) => Promise<ExportTable<any>>; // eslint-disable-line @typescript-eslint/no-explicit-any
}

export const REPORTS: ReportDef[] = [
  {
    id: "daily-sales",
    title: "Daily sales",
    description: "Revenue, orders and payment split for each business date.",
    async build(range) {
      const r = await api.reports.range(range);
      return {
        fileName: `daily-sales_${stamp(range)}`,
        sheet: "Daily sales",
        columns: [
          { header: "Business date", width: 13, value: (d) => d.date },
          { header: "Day starts", width: 22, value: (d) => formatFullDateTime(businessDayBounds(d.date).start.toISOString()) },
          { header: "Orders", width: 9, value: (d) => d.orders },
          { header: "Revenue (PKR)", width: 14, value: (d) => money(d.revenue) },
          { header: "Cash (PKR)", width: 12, value: (d) => money(d.cash) },
          { header: "Online (PKR)", width: 12, value: (d) => money(d.online) },
        ],
        rows: r.series,
      } satisfies ExportTable<(typeof r.series)[number]>;
    },
  },
  {
    id: "monthly-revenue",
    title: "Monthly revenue",
    description: "Revenue and completed orders grouped by month.",
    async build(range) {
      const r = await api.reports.range(range);
      const months = new Map<string, { month: string; revenue: number; cash: number; online: number; orders: number }>();
      for (const d of r.series) {
        const k = d.date.slice(0, 7);
        const m = months.get(k) ?? { month: k, revenue: 0, cash: 0, online: 0, orders: 0 };
        m.revenue += d.revenue;
        m.cash += d.cash;
        m.online += d.online;
        m.orders += d.orders;
        months.set(k, m);
      }
      const rows = [...months.values()];
      return {
        fileName: `monthly-revenue_${stamp(range)}`,
        sheet: "Monthly revenue",
        columns: [
          { header: "Month", width: 10, value: (m) => m.month },
          { header: "Orders", width: 9, value: (m) => m.orders },
          { header: "Revenue (PKR)", width: 14, value: (m) => money(m.revenue) },
          { header: "Cash (PKR)", width: 12, value: (m) => money(m.cash) },
          { header: "Online (PKR)", width: 12, value: (m) => money(m.online) },
        ],
        rows,
      } satisfies ExportTable<(typeof rows)[number]>;
    },
  },
  {
    id: "order-history",
    title: "Order history",
    description: "Every order in the range with items, status and payment.",
    async build(range) {
      const q: OrderQuery = { status: "all", range };
      return ordersTable(await api.orders.list(q), `order-history_${stamp(range)}`);
    },
  },
  {
    id: "cancelled-orders",
    title: "Cancelled orders",
    description: "Cancelled tickets with time, reason and value.",
    async build(range) {
      return ordersTable(await api.orders.list({ status: "cancelled", range }), `cancelled-orders_${stamp(range)}`, "Cancelled");
    },
  },
  {
    id: "item-sales",
    title: "Item sales",
    description: "Food and beverage quantities and sales from completed orders.",
    async build(range) {
      const r = await api.reports.range(range);
      const rows = [
        ...r.items.food.map((e) => ({ ...e, category: "Food" })),
        ...r.items.beverage.map((e) => ({ ...e, category: "Drinks & Beverages" })),
        ...r.items.shisha.map((e) => ({ ...e, category: "Shisha" })),
      ];
      return {
        fileName: `item-sales_${stamp(range)}`,
        sheet: "Item sales",
        columns: [
          { header: "Category", width: 18, value: (e) => e.category },
          { header: "Item", width: 32, value: (e) => e.label },
          { header: "Quantity", width: 10, value: (e) => e.quantity },
          { header: "Sales (PKR)", width: 13, value: (e) => money(e.sales) },
        ],
        rows,
      } satisfies ExportTable<(typeof rows)[number]>;
    },
  },
  {
    id: "shisha",
    title: "Shisha flavors and combinations",
    description: "Flavor popularity and every configured combination sold.",
    async build(range) {
      const r = await api.reports.range(range);
      const rows = [
        ...r.flavors.map((e) => ({ ...e, type: "Flavor" })),
        ...r.items.shisha.map((e) => ({ ...e, type: e.key.includes("+") ? "Combination" : "Single flavor" })),
      ];
      return {
        fileName: `shisha-sales_${stamp(range)}`,
        sheet: "Shisha",
        columns: [
          { header: "Type", width: 14, value: (e) => e.type },
          { header: "Flavor or combination", width: 36, value: (e) => e.label },
          { header: "Shishas", width: 10, value: (e) => e.quantity },
          { header: "Sales (PKR)", width: 13, value: (e) => money(e.sales) },
        ],
        rows,
      } satisfies ExportTable<(typeof rows)[number]>;
    },
  },
  {
    id: "payment-methods",
    title: "Payment-method breakdown",
    description: "Cash and online totals per business date.",
    async build(range) {
      const r = await api.reports.range(range);
      const rows = [...r.series, { date: "Total", revenue: r.totals.revenue, cash: r.totals.cash, online: r.totals.online, orders: r.totals.orders }];
      return {
        fileName: `payment-methods_${stamp(range)}`,
        sheet: "Payments",
        columns: [
          { header: "Business date", width: 13, value: (d) => d.date },
          { header: "Cash (PKR)", width: 12, value: (d) => money(d.cash) },
          { header: "Online (PKR)", width: 12, value: (d) => money(d.online) },
          { header: "Total (PKR)", width: 12, value: (d) => money(d.revenue) },
          { header: "Cash share", width: 11, value: (d) => (d.revenue ? `${((d.cash / d.revenue) * 100).toFixed(1)}%` : "") },
        ],
        rows,
      } satisfies ExportTable<(typeof rows)[number]>;
    },
  },
  {
    id: "price-adjustments",
    title: "Price adjustment history",
    description: "Lines sold at a price different from the menu price.",
    async build(range) {
      const r = await api.reports.range(range);
      return {
        fileName: `price-adjustments_${stamp(range)}`,
        sheet: "Price adjustments",
        columns: [
          { header: "Order", width: 9, value: (a) => a.orderNumber },
          { header: "Business date", width: 13, value: (a) => a.businessDate },
          { header: "Item", width: 34, value: (a) => a.itemName },
          { header: "Quantity", width: 9, value: (a) => a.quantity },
          { header: "Base price (PKR)", width: 15, value: (a) => a.basePrice },
          { header: "Sold at (PKR)", width: 13, value: (a) => a.unitPrice },
          { header: "Difference (PKR)", width: 15, value: (a) => a.difference },
          { header: "Order status", width: 12, value: (a) => a.status },
        ],
        rows: r.adjustments,
      } satisfies ExportTable<(typeof r.adjustments)[number]>;
    },
  },
  {
    id: "customer-frequency",
    title: "Customer visit frequency",
    description: "Completed visits per customer, in range and all time.",
    async build(range) {
      const r = await api.reports.range(range);
      const all = await api.customers.list();
      const inRange = new Map(r.customers.frequent.map((c) => [c.id, c.periodVisits]));
      const rows = all.map((c) => ({ ...c, periodVisits: inRange.get(c.id) ?? 0 })).sort((a, b) => b.periodVisits - a.periodVisits || b.visits - a.visits);
      return {
        fileName: `customer-frequency_${stamp(range)}`,
        sheet: "Customers",
        columns: [
          { header: "Customer ID", width: 14, value: (c) => c.id },
          { header: "Name", width: 24, value: (c) => c.name },
          { header: "Visits in range", width: 14, value: (c) => c.periodVisits },
          { header: "Visits all time", width: 14, value: (c) => c.visits },
          { header: "Last visit", width: 22, value: (c) => (c.lastVisitAt ? formatFullDateTime(c.lastVisitAt) : "") },
          { header: "Customer since", width: 22, value: (c) => formatFullDateTime(c.createdAt) },
        ],
        rows,
      } satisfies ExportTable<(typeof rows)[number]>;
    },
  },
  {
    id: "audit-log",
    title: "Audit log",
    description: "Every recorded action with actor, time and change.",
    async build(range) {
      return auditTable({ range }, `audit-log_${stamp(range)}`);
    },
  },
];

export async function auditTable(q: AuditQuery, fileName: string) {
  const { items } = await api.audit.list(q, 0, 100_000);
  return {
    fileName,
    sheet: "Audit log",
    columns: [
      { header: "Event ID", width: 12, value: (e) => e.id },
      { header: "Time", width: 24, value: (e) => formatFullDateTime(e.at) },
      { header: "Event", width: 22, value: (e) => e.type },
      { header: "Entity", width: 12, value: (e) => e.entity },
      { header: "Reference", width: 18, value: (e) => e.entityLabel },
      { header: "Actor", width: 18, value: (e) => e.actorName },
      { header: "Previous", width: 24, value: (e) => e.prev },
      { header: "New", width: 24, value: (e) => e.next },
      { header: "Details", width: 34, value: (e) => e.details },
    ],
    rows: items,
  } satisfies ExportTable<(typeof items)[number]>;
}
