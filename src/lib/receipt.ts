/**
 * Receipt layouts for an 80mm thermal printer, as standalone HTML documents.
 *
 * Thermal heads print pure black only, so there are no greys or tints, and the
 * text sits in the 72mm the head can reach on 80mm paper.
 */
import { formatDateTime, formatNumber, lineLabel, tableLabel } from "./format";
import type { Order, OrderItem } from "./types";

/** One row of an "items added" slip. */
export interface SlipLine {
  name: string;
  quantity: number;
}

/** One row of the final receipt, with its price. */
interface Row extends SlipLine {
  unitPrice: number;
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
/** Names are typed by staff, so they are always escaped before going into HTML. */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPES[c]!);
const rs = (n: number) => `Rs ${formatNumber(n)}`;

const CSS = `
  @page { size: 80mm 200mm; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html { color-scheme: light; background: #fff; }
  body { width: 80mm; padding: 3mm 6mm 5mm 4mm; background: #fff; color: #000; font: 500 13px/1.35 Arial, "Segoe UI", sans-serif; }
  h1 { font-size: 22px; line-height: 1.15; text-align: center; overflow-wrap: anywhere; }
  .kind { margin-top: 1mm; text-align: center; font-size: 13px; font-weight: 700; }
  hr { border: 0; border-top: 1px dashed #000; margin: 2.5mm 0; }
  .row { display: flex; justify-content: space-between; gap: 3mm; }
  .row > :first-child { flex: none; }
  .row > :last-child { text-align: right; font-weight: 700; min-width: 0; overflow-wrap: anywhere; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  th { font-size: 12px; text-align: left; padding-bottom: 1mm; }
  td { vertical-align: top; padding: 0.8mm 0; }
  tr { break-inside: avoid; }
  .q { width: 9mm; font-weight: 700; }
  .a { width: 19mm; text-align: right; white-space: nowrap; }
  .n { overflow-wrap: anywhere; padding-right: 2mm; }
  .each { display: block; font-size: 11px; }
  .big td { font-size: 16px; font-weight: 700; }
  .total { font-size: 19px; font-weight: 700; }
  .foot { text-align: center; }
`;

function page(title: string, body: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>${body}</body></html>`;
}

const row = (label: string, value: string, cls = "") =>
  `<div class="row ${cls}"><span>${esc(label)}</span><span>${esc(value)}</span></div>`;

function table(rows: Row[]) {
  const body = rows
    .map(
      (r) =>
        `<tr><td class="q">${r.quantity}</td><td class="n">${esc(r.name)}${
          r.quantity > 1 ? `<span class="each">${rs(r.unitPrice)} each</span>` : ""
        }</td><td class="a">${formatNumber(r.unitPrice * r.quantity)}</td></tr>`,
    )
    .join("");
  return `<table><thead><tr><th class="q">Qty</th><th class="n">Item</th><th class="a">Rs</th></tr></thead><tbody>${body}</tbody></table>`;
}

const toRow = (i: OrderItem): Row => ({ name: lineLabel(i), quantity: i.quantity, unitPrice: i.unitPrice });

const orderRows = (order: Order, at: string) => row("Order", `#${order.number}`) + row("Date", formatDateTime(at));

/**
 * Printed when items are added: who it is for as the heading (customer, table
 * or both), then only the new items in large type. No prices; those are on the
 * final receipt. A repeat says so, so the kitchen doesn't make the items twice.
 */
export function itemSlipHtml(order: Order, lines: SlipLine[], again = false) {
  const heading = [order.customerName, order.tableNumber && tableLabel(order.tableNumber)]
    .filter((h): h is string => !!h)
    .map((h) => `<h1>${esc(h)}</h1>`)
    .join("");
  const items = lines.map((l) => `<tr><td class="q">${l.quantity}</td><td class="n">${esc(l.name)}</td></tr>`).join("");
  return page(
    `Order ${order.number} items`,
    `${heading}<p class="kind">${again ? "Items, printed again" : "Items added"}</p><hr>${orderRows(order, new Date().toISOString())}<hr><table class="big"><thead><tr><th class="q">Qty</th><th class="n">Item</th></tr></thead><tbody>${items}</tbody></table>`,
  );
}

/** Printed when the order is completed: every item, the service charge, the total and the payment. */
export function orderReceiptHtml(business: string, order: Order) {
  const pay = order.payments[0];
  const payment = pay
    ? row("Paid by", pay.method === "cash" ? "Cash" : "Online") +
      (pay.method === "cash" ? row("Received", rs(pay.amountReceived)) + row("Change", rs(pay.amountReceived - pay.amount)) : "")
    : "";
  const who =
    (order.customerName ? row("Customer", order.customerName) : "") + (order.tableNumber ? row("Table", order.tableNumber) : "");
  const charge = order.serviceCharge ? row("Subtotal", rs(order.subtotal)) + row("Service charge", rs(order.serviceCharge)) : "";
  return page(
    `Order ${order.number} receipt`,
    `<h1>${esc(business)}</h1><p class="kind">Receipt</p><hr>${orderRows(order, order.completedAt ?? order.createdAt)}${who}<hr>${table(
      order.items.map(toRow),
    )}<hr>${charge}${row("Total", rs(order.total), "total")}${payment}<hr><p class="foot">Thank you for visiting!</p>`,
  );
}

/** A sample that shows whether the paper width and the cut are set up right. */
export function testSlipHtml(business: string) {
  return page(
    "Printer test",
    `<h1>${esc(business)}</h1><p class="kind">Printer test</p><hr>${row("Date", formatDateTime(new Date().toISOString()))}${row(
      "Left edge",
      "Right edge",
    )}<hr>${table([
      { name: "Sample item", quantity: 1, unitPrice: 450 },
      { name: "Sample item with a long name that wraps", quantity: 2, unitPrice: 1200 },
    ])}<hr><p class="foot">If both edges are readable and the paper was cut below this line, the printer is ready.</p>`,
  );
}
