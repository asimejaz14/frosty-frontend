/**
 * Exports: designed PDF and Excel files built by the server
 * (`GET /exports/:report`), downloaded to the device.
 *
 * Every export goes through `getExport`, so the file always uses the same
 * filters the screen shows.
 */
import { api } from "./api";
import type { ExportFile, ExportFormat, ExportParams, ExportReportId } from "./types";

export type { ExportFormat };

export interface ReportDef {
  id: ExportReportId;
  title: string;
  description: string;
  /** "range": uses the picked dates. "day": one business date (the last day picked). */
  scope: "range" | "day";
}

/** Reports offered on the Reports page, in the order staff see them. */
export const REPORTS: ReportDef[] = [
  { id: "summary", title: "Sales summary", description: "Revenue, payments, items, shisha, customers and price changes.", scope: "range" },
  { id: "closing", title: "Daily closing report", description: "One business day: totals, running orders, items and adjustments.", scope: "day" },
  { id: "daily-sales", title: "Daily sales", description: "Revenue, orders and the cash and online split for each day.", scope: "range" },
  { id: "monthly-revenue", title: "Monthly revenue", description: "Revenue and orders grouped by month.", scope: "range" },
  { id: "item-sales", title: "Item sales", description: "Every food, drink and shisha sold, with quantities and sales.", scope: "range" },
  { id: "shisha", title: "Shisha sales", description: "Every shisha by its flavors, and flavor popularity.", scope: "range" },
  { id: "payments", title: "Payment methods", description: "Cash and online totals for each day.", scope: "range" },
  { id: "adjustments", title: "Price adjustments", description: "Lines sold at a price different from the menu.", scope: "range" },
  { id: "customers", title: "Customer visits", description: "Every customer with visits in the period and all time.", scope: "range" },
  { id: "orders", title: "Order history", description: "Every order with items, status and payment.", scope: "range" },
  { id: "audit", title: "Audit log", description: "Every recorded action, with who did it and when.", scope: "range" },
];

export const FORMAT_LABEL: Record<ExportFormat, string> = { pdf: "PDF", xlsx: "Excel" };

const PREF_KEY = "frosty.export-format";

export function preferredFormat(): ExportFormat {
  if (typeof window === "undefined") return "pdf";
  return window.localStorage.getItem(PREF_KEY) === "xlsx" ? "xlsx" : "pdf";
}

export function rememberFormat(f: ExportFormat) {
  try {
    window.localStorage.setItem(PREF_KEY, f);
  } catch {
    /* private mode */
  }
}

export function getExport(report: ExportReportId, format: ExportFormat, params: ExportParams): Promise<ExportFile> {
  return api.exports.file(report, format, params);
}

export function downloadFile({ blob, fileName }: ExportFile) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
