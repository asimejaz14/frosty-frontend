"use client";

/**
 * Prints receipts from the browser to this device's own printer.
 *
 * The app is hosted in the cloud and can't reach a printer directly, so it uses
 * the browser's print command. Chrome started with `--kiosk-printing` sends it
 * straight to the default printer; otherwise the print window opens. Setup:
 * docs/receipt-printing.md.
 */
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { itemSlipHtml, type SlipLine } from "./receipt";
import { lineLabel } from "./format";
import type { Order, OrderItem } from "./types";

/* ---------- settings, kept on this device only ---------- */

export interface PrintPrefs {
  /** Print a slip whenever items are added to an order. */
  items: boolean;
  /** Print the receipt when an order is completed. */
  receipt: boolean;
}

const KEY = "frosty.print";
/** Off until switched on, so phones without a printer never open a print window. */
const OFF: PrintPrefs = { items: false, receipt: false };
let cached: PrintPrefs | null = null;
const listeners = new Set<() => void>();

export function getPrintPrefs(): PrintPrefs {
  if (typeof window === "undefined") return OFF;
  if (cached) return cached;
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Partial<PrintPrefs> | null;
    cached = { items: v?.items === true, receipt: v?.receipt === true };
  } catch {
    cached = OFF;
  }
  return cached;
}

export function setPrintPrefs(next: Partial<PrintPrefs>) {
  cached = { ...getPrintPrefs(), ...next };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(cached));
  } catch {
    /* private mode: applies until the page is closed */
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  // Another tab on this device changed the setting.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY && e.key !== null) return;
    cached = null;
    cb();
  };
  listeners.add(cb);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export const usePrintPrefs = () => useSyncExternalStore(subscribe, getPrintPrefs, () => OFF);

/* ---------- printing ---------- */

const PX_PER_MM = 96 / 25.4;
let queue: Promise<void> = Promise.resolve();

/** Prints one document at a time, in order. Never throws: a printer problem must not block an order. */
export function printHtml(html: string): Promise<void> {
  queue = queue.then(() => printNow(html)).catch(() => {
    toast.error("Couldn't print", { description: "The order is saved. Check the printer, then print again." });
  });
  return queue;
}

async function printNow(html: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:80mm;height:10px;border:0;";
  try {
    await new Promise<void>((resolve, reject) => {
      frame.onload = () => resolve();
      frame.onerror = () => reject(new Error("Receipt did not load"));
      frame.srcdoc = html;
      document.body.appendChild(frame);
    });
    const win = frame.contentWindow!;
    const doc = frame.contentDocument!;
    // The page is as tall as the receipt, so the printer cuts right after it.
    // At least 81mm: a page wider than tall would be treated as landscape.
    const height = Math.max(81, Math.ceil(doc.body.getBoundingClientRect().height / PX_PER_MM) + 2);
    const size = doc.createElement("style");
    size.textContent = `@page { size: 80mm ${height}mm; margin: 0; }`;
    doc.head.appendChild(size);
    await new Promise<void>((resolve) => {
      const limit = setTimeout(resolve, 30_000);
      win.addEventListener("afterprint", () => {
        clearTimeout(limit);
        resolve();
      });
      win.focus();
      win.print();
    });
  } finally {
    // Removed a moment later: some browsers still read the page after `afterprint`.
    setTimeout(() => frame.remove(), 1000);
  }
}

/* ---------- item slips ---------- */

/** Quick taps on the same order share one slip instead of printing one each. */
const GROUP_MS = 1500;
const waiting = new Map<string, { order: Order; lines: Map<string, SlipLine>; timer: number }>();

/**
 * Adds items to the order's next slip. A negative quantity takes back items
 * still waiting to print; items already printed are not affected.
 */
export function queueItemSlip(order: Order, line: SlipLine) {
  if (!getPrintPrefs().items) return;
  const slip = waiting.get(order.id) ?? { order, lines: new Map<string, SlipLine>(), timer: 0 };
  const quantity = (slip.lines.get(line.name)?.quantity ?? 0) + line.quantity;
  if (quantity > 0) slip.lines.set(line.name, { ...line, quantity });
  else slip.lines.delete(line.name);
  window.clearTimeout(slip.timer);
  slip.order = order;
  slip.timer = window.setTimeout(() => flushItemSlip(order.id), GROUP_MS);
  waiting.set(order.id, slip);
}

/** Prints the order's waiting slip now, so it always comes out before the receipt. */
export function flushItemSlip(orderId: string) {
  const slip = waiting.get(orderId);
  if (!slip) return;
  window.clearTimeout(slip.timer);
  waiting.delete(orderId);
  if (slip.lines.size) void printHtml(itemSlipHtml(slip.order, [...slip.lines.values()]));
}

/** Prints items of an order again, whatever the printing settings are: staff asked for it. */
export function printItemsAgain(order: Order, items: OrderItem[] = order.items) {
  // A slip still waiting comes out first, as the original.
  flushItemSlip(order.id);
  void printHtml(itemSlipHtml(order, items.map((i) => ({ name: lineLabel(i), quantity: i.quantity })), true));
}
