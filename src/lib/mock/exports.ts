/**
 * PDF and Excel files for demo mode, built in the browser from demo data.
 * On the live portal the server designs these files; the demo's are simpler
 * but carry the same figures. Loaded only when someone exports.
 */
import { describe, EVENT_META } from "@/components/audit/event-row";
import {
  formatBusinessDate,
  formatBusinessDateShort,
  formatDateTime,
  formatFullDateTime,
  formatNumber,
  formatPKR,
  formatRange,
  lineLabel,
  tableLabel,
} from "../format";
import type { DateRange, DaySeriesPoint, ExportFile, ExportFormat, ExportParams, ExportReportId, PriceAdjustment, RankedEntry, Totals } from "../types";
import type { ExportSource } from "./server";

type Cell = string | number;
interface Column {
  label: string;
  /** Share of the page width. */
  width: number;
  /** Whole numbers, right-aligned. */
  number?: boolean;
}
interface Table {
  title: string;
  columns: Column[];
  rows: Cell[][];
  total?: Cell[];
}
interface Report {
  title: string;
  period: string;
  cards: [string, string][];
  tables: Table[];
}

const text = (label: string, width: number): Column => ({ label, width });
const num = (label: string, width: number): Column => ({ label, width, number: true });
const sum = <T,>(list: T[], f: (t: T) => number) => list.reduce((s, x) => s + f(x), 0);

const TITLES: Record<ExportReportId, string> = {
  summary: "Sales summary",
  closing: "Daily closing report",
  "daily-sales": "Daily sales",
  "monthly-revenue": "Monthly revenue",
  "item-sales": "Item sales",
  shisha: "Shisha sales",
  payments: "Payment methods",
  adjustments: "Price adjustments",
  customers: "Customer visits",
  orders: "Order history",
  audit: "Audit log",
};

const totalCards = (t: Totals): [string, string][] => [
  ["Revenue", formatPKR(t.revenue)],
  ["Cash", formatPKR(t.cash)],
  ["Online", formatPKR(t.online)],
  ["Completed orders", formatNumber(t.completed)],
  ["Average order", formatPKR(t.averageOrderValue)],
  ["Service charges", formatPKR(t.serviceCharges ?? 0)],
  ["Cancelled", formatNumber(t.cancelled)],
  ["Still running", formatNumber(t.running)],
];

function ranked(title: string, list: RankedEntry[]): Table {
  const all = sum(list, (e) => e.sales);
  return {
    title,
    columns: [text("Item", 5), num("Quantity", 1.5), num("Sales (Rs)", 2), num("Share (%)", 1.5)],
    rows: list.map((e) => [e.label, e.quantity, Math.round(e.sales), all ? Math.round((e.sales / all) * 100) : 0]),
    total: ["Total", sum(list, (e) => e.quantity), Math.round(all), all ? 100 : 0],
  };
}

function days(title: string, first: string, rows: (Omit<DaySeriesPoint, "date"> & { label: string })[]): Table {
  return {
    title,
    columns: [text(first, 3), num("Orders", 1.2), num("Cash (Rs)", 1.8), num("Online (Rs)", 1.8), num("Revenue (Rs)", 1.8)],
    rows: rows.map((r) => [r.label, r.orders, r.cash, r.online, r.revenue]),
    total: ["Total", sum(rows, (r) => r.orders), sum(rows, (r) => r.cash), sum(rows, (r) => r.online), sum(rows, (r) => r.revenue)],
  };
}

const dayRows = (series: DaySeriesPoint[]) => series.map((p) => ({ ...p, label: formatBusinessDateShort(p.date) }));

function months(series: DaySeriesPoint[]) {
  const map = new Map<string, Omit<DaySeriesPoint, "date"> & { label: string }>();
  for (const p of series) {
    const key = p.date.slice(0, 7);
    const m = map.get(key) ?? {
      label: new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${key}-15T12:00:00Z`)),
      revenue: 0, orders: 0, cash: 0, online: 0,
    };
    m.revenue += p.revenue;
    m.orders += p.orders;
    m.cash += p.cash;
    m.online += p.online;
    map.set(key, m);
  }
  return [...map.values()];
}

const adjustments = (list: PriceAdjustment[]): Table => ({
  title: "Price adjustments",
  columns: [text("Order", 1), text("Date", 1.6), text("Item", 4), num("Qty", 0.8), num("Menu price", 1.5), num("Sold at", 1.4), num("Difference", 1.5)],
  rows: list.map((a) => [`#${a.orderNumber}`, formatBusinessDateShort(a.businessDate), a.itemName, a.quantity, a.basePrice, a.unitPrice, a.difference]),
  total: ["Net", "", "", sum(list, (a) => a.quantity), "", "", sum(list, (a) => a.difference)],
});

function buildReport(src: ExportSource, report: ExportReportId, p: ExportParams): Report {
  const period = report === "closing" ? formatBusinessDate(src.closing!.businessDate) : p.range ? formatRange(p.range.from, p.range.to) : "All dates";
  const base = { title: TITLES[report], period, cards: [] as Report["cards"] };
  const items = (x: { food: RankedEntry[]; beverage: RankedEntry[]; shisha: RankedEntry[] }) => [
    ranked("Food", x.food),
    ranked("Drinks and beverages", x.beverage),
    ranked("Shisha", x.shisha),
  ];

  if (report === "closing") {
    const c = src.closing!;
    const running: Table = {
      title: "Orders still running",
      columns: [text("Order", 1), text("Customer", 3), text("Table", 2), text("Opened", 2.5), num("Total (Rs)", 1.5)],
      rows: c.runningOrders.map((o) => [`#${o.number}`, o.customerName ?? "-", o.tableNumber ? tableLabel(o.tableNumber) : "-", formatDateTime(o.createdAt), o.total]),
    };
    return { ...base, cards: totalCards(c.totals), tables: [...(running.rows.length ? [running] : []), ...items(c.items), adjustments(c.adjustments)] };
  }
  if (report === "orders") {
    const done = src.orders.filter((o) => o.status === "completed");
    return {
      ...base,
      cards: [
        ["Orders", formatNumber(src.orders.length)],
        ["Completed", formatNumber(done.length)],
        ["Collected", formatPKR(sum(done, (o) => o.total))],
        ["Cancelled", formatNumber(src.orders.filter((o) => o.status === "cancelled").length)],
      ],
      tables: [
        {
          title: "Orders",
          columns: [text("Order", 0.9), text("Opened", 1.9), text("Customer", 1.9), text("Table", 1.6), text("Items", 4.2), text("Status", 1.3), text("Paid by", 1), num("Total (Rs)", 1.3)],
          rows: src.orders.map((o) => [
            `#${o.number}`, formatDateTime(o.createdAt), o.customerName ?? "-", o.tableNumber ? tableLabel(o.tableNumber) : "-",
            o.items.map((i) => `${i.quantity}x ${lineLabel(i)}`).join(", "), o.status[0]!.toUpperCase() + o.status.slice(1),
            o.payments[0] ? (o.payments[0].method === "cash" ? "Cash" : "Online") : "-", o.total,
          ]),
        },
      ],
    };
  }
  if (report === "audit") {
    return {
      ...base,
      cards: [["Recorded actions", formatNumber(src.audit.length)]],
      tables: [
        {
          title: "Actions",
          columns: [text("When", 2), text("Who", 1.8), text("Action", 2), text("About", 1.6), text("Details", 5)],
          rows: src.audit.map((e) => {
            const d = describe(e);
            return [
              formatDateTime(e.at), e.actorName, EVENT_META[e.type].label, e.entityLabel,
              [d.main, d.change && `${d.change[0] || "-"} to ${d.change[1] || "-"}`].filter(Boolean).join(": "),
            ];
          }),
        },
      ],
    };
  }

  const r = src.range!;
  const { cash, online, revenue } = r.totals;
  const money: Report["cards"] = [
    ["Revenue", formatPKR(revenue)],
    ["Cash", formatPKR(cash)],
    ["Online", formatPKR(online)],
    ["Orders", formatNumber(r.totals.orders)],
  ];
  switch (report) {
    case "daily-sales":
      return { ...base, cards: money, tables: [days("Each day", "Date", dayRows(r.series))] };
    case "monthly-revenue":
      return { ...base, cards: money, tables: [days("Each month", "Month", months(r.series))] };
    case "payments":
      return {
        ...base,
        cards: [["Cash", formatPKR(cash)], ["Online", formatPKR(online)], ["Cash share", `${revenue ? Math.round((cash / revenue) * 100) : 0}%`]],
        tables: [days("Cash and online", "Date", dayRows(r.series))],
      };
    case "item-sales":
      return {
        ...base,
        cards: [
          ["Food", formatPKR(sum(r.items.food, (e) => e.sales))],
          ["Drinks", formatPKR(sum(r.items.beverage, (e) => e.sales))],
          ["Shisha", formatPKR(sum(r.items.shisha, (e) => e.sales))],
          ["Items sold", formatNumber(sum([...r.items.food, ...r.items.beverage, ...r.items.shisha], (e) => e.quantity))],
        ],
        tables: items(r.items),
      };
    case "shisha":
      return {
        ...base,
        cards: [["Shishas sold", formatNumber(sum(r.items.shisha, (e) => e.quantity))], ["Shisha sales", formatPKR(sum(r.items.shisha, (e) => e.sales))]],
        tables: [ranked("Shisha, as ordered", r.items.shisha), ranked("Flavor popularity", r.flavors)],
      };
    case "adjustments":
      return {
        ...base,
        cards: [["Lines changed", formatNumber(r.adjustments.length)], ["Net difference", formatPKR(sum(r.adjustments, (a) => a.difference))]],
        tables: [adjustments(r.adjustments)],
      };
    case "customers":
      return {
        ...base,
        cards: [
          ["Registered", formatNumber(r.customers.totalRegistered)],
          ["New in period", formatNumber(r.customers.newInPeriod)],
          ["Returning", formatNumber(r.customers.repeatInPeriod)],
          ["Visits in period", formatNumber(r.customers.visitsInPeriod)],
        ],
        tables: [
          {
            title: "Customers",
            columns: [text("Customer", 3), num("Visits in period", 1.7), num("All visits", 1.3), num("Total spent (Rs)", 1.8), text("Last visit", 2.2)],
            rows: src.customers.map((c) => [c.name, c.periodVisits, c.visits, c.totalSpent ?? 0, c.lastVisitAt ? formatDateTime(c.lastVisitAt) : "-"]),
          },
        ],
      };
    default:
      return { ...base, cards: totalCards(r.totals), tables: [days("Each day", "Date", dayRows(r.series)), ...items(r.items), adjustments(r.adjustments)] };
  }
}

const period = (p: ExportParams): DateRange | null => p.range ?? (p.businessDate ? { from: p.businessDate, to: p.businessDate } : null);

export function buildDemoExport(src: ExportSource, id: ExportReportId, format: ExportFormat, p: ExportParams): ExportFile {
  const report = buildReport(src, id, p);
  const dates = period(p);
  const slug = src.business.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "report";
  const when = !dates ? "" : dates.from === dates.to ? `_${dates.from}` : `_${dates.from}_to_${dates.to}`;
  return {
    blob: format === "pdf" ? toPdf(src.business, report) : toXlsx(src.business, report),
    fileName: `${slug}_${id}${when}_demo.${format}`,
  };
}

/** One byte per character, which both formats' containers need. */
function latin1(s: string) {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
}

/* ---------- PDF ---------- */

const INK = "0.08 0.09 0.09";
const SOFT = "0.42 0.45 0.44";
const EMBER = "0.89 0.34 0.17";

function toPdf(business: string, report: Report): Blob {
  // A4, turned sideways when a table has many columns.
  const wide = report.tables.some((t) => t.columns.length > 7);
  const PAGE = { w: wide ? 842 : 595, h: wide ? 595 : 842, margin: 40 };
  // Arial has the same letter widths as the PDF's built-in Helvetica.
  const ruler = document.createElement("canvas").getContext("2d")!;
  const widthOf = (s: string, size: number, bold: boolean) => {
    ruler.font = `${bold ? "bold " : ""}100px Arial, Helvetica, sans-serif`;
    return (ruler.measureText(s).width * size) / 100;
  };
  // The built-in font has no letters beyond Latin-1.
  const plain = (s: string) => s.replace(/[\u2013\u2014]/g, "-").replace(/[\u2018\u2019]/g, "'").replace(/[^\x20-\x7e\xa0-\xff]/g, "?");
  const fit = (s: string, size: number, bold: boolean, max: number) => {
    if (widthOf(s, size, bold) <= max) return s;
    let lo = 0;
    let hi = s.length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (widthOf(`${s.slice(0, mid)}...`, size, bold) <= max) lo = mid;
      else hi = mid - 1;
    }
    return `${s.slice(0, lo).trimEnd()}...`;
  };

  const pages: string[][] = [];
  let out: string[] = [];
  let y = 0;
  const inner = PAGE.w - PAGE.margin * 2;
  const rect = (x: number, top: number, w: number, h: number, color: string) =>
    out.push(`${color} rg ${x.toFixed(1)} ${(PAGE.h - top - h).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`);
  const write = (s: string, x: number, base: number, size: number, o: { bold?: boolean; color?: string; right?: boolean; max?: number } = {}) => {
    const bold = !!o.bold;
    const str = fit(plain(s), size, bold, o.max ?? inner);
    const left = o.right ? x - widthOf(str, size, bold) : x;
    out.push(
      `BT /${bold ? "F2" : "F1"} ${size} Tf ${o.color ?? INK} rg ${left.toFixed(1)} ${(PAGE.h - base).toFixed(1)} Td (${str.replace(/[\\()]/g, "\\$&")}) Tj ET`,
    );
  };
  const newPage = () => {
    out = [];
    pages.push(out);
    y = PAGE.margin;
  };

  newPage();
  rect(PAGE.margin, y, 26, 26, INK);
  rect(PAGE.margin + 9, y + 9, 8, 8, EMBER);
  write(business, PAGE.margin + 36, y + 12, 12, { bold: true });
  write("Point of sale", PAGE.margin + 36, y + 24, 8.5, { color: SOFT });
  write("Demo data", PAGE.w - PAGE.margin, y + 12, 9, { bold: true, color: EMBER, right: true });
  write(`Made ${formatFullDateTime(new Date().toISOString())}`, PAGE.w - PAGE.margin, y + 24, 8.5, { color: SOFT, right: true });
  y += 62;
  write(report.title, PAGE.margin, y, 22, { bold: true });
  write(report.period, PAGE.margin, y + 18, 10.5, { color: SOFT });
  y += 36;

  const across = 4;
  const gap = 8;
  const cardW = (inner - gap * (across - 1)) / across;
  report.cards.forEach(([label, value], i) => {
    const x = PAGE.margin + (i % across) * (cardW + gap);
    const top = y + Math.floor(i / across) * 54;
    rect(x, top, cardW, 46, "0.95 0.96 0.95");
    write(label, x + 10, top + 17, 8.5, { color: SOFT, max: cardW - 20 });
    write(value, x + 10, top + 35, 13, { bold: true, max: cardW - 20 });
  });
  y += Math.ceil(report.cards.length / across) * 54 + 14;

  const bottom = PAGE.h - 56;
  const rowH = 18;
  for (const t of report.tables) {
    const units = sum(t.columns, (c) => c.width);
    let widths = t.columns.map((c) => (c.width / units) * inner);
    // When something would be cut off, every column gets the room it needs and the longest one takes what is left.
    const needs = t.columns.map((c, i) =>
      Math.max(
        widthOf(c.label, 8.5, true),
        ...[...t.rows, t.total ?? []].map((r) => (r[i] === undefined ? 0 : widthOf(typeof r[i] === "number" ? formatNumber(r[i]) : r[i], 8.5, r === t.total))),
      ) + 13,
    );
    if (needs.some((n, i) => n > widths[i]!)) {
      const longest = needs.indexOf(Math.max(...needs));
      const rest = inner - needs.reduce((s, n, i) => (i === longest ? s : s + n), 0);
      if (rest > 80) widths = needs.map((n, i) => (i === longest ? rest : n));
    }
    const row = (cells: Cell[], o: { bold?: boolean; color?: string }) => {
      let x = PAGE.margin;
      cells.forEach((c, i) => {
        const w = widths[i]!;
        const s = typeof c === "number" ? formatNumber(c) : c;
        if (s) write(s, t.columns[i]!.number ? x + w - 6 : x + 6, y + 12, 8.5, { ...o, right: t.columns[i]!.number, max: w - 12 });
        x += w;
      });
      y += rowH;
    };
    const header = () => {
      rect(PAGE.margin, y, inner, rowH, INK);
      row(t.columns.map((c) => c.label), { bold: true, color: "1 1 1" });
    };
    if (y + 24 + rowH * 3 > bottom) newPage();
    write(t.title, PAGE.margin, y + 12, 12, { bold: true });
    y += 22;
    header();
    if (!t.rows.length) row(["Nothing in this period"], { color: SOFT });
    for (const cells of t.rows) {
      if (y + rowH > bottom) {
        newPage();
        header();
      }
      row(cells, {});
      rect(PAGE.margin, y - 0.5, inner, 0.5, "0.88 0.89 0.88");
    }
    if (t.total && t.rows.length) {
      if (y + rowH > bottom) newPage();
      rect(PAGE.margin, y, inner, rowH, "0.95 0.96 0.95");
      row(t.total, { bold: true });
    }
    y += 20;
  }

  pages.forEach((page, i) => {
    out = page;
    write(`${business}, ${report.title}`, PAGE.margin, PAGE.h - 28, 8, { color: SOFT });
    write(`Page ${i + 1} of ${pages.length}`, PAGE.w - PAGE.margin, PAGE.h - 28, 8, { color: SOFT, right: true });
  });

  const font = (name: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(" ")}] >>`,
    font("Helvetica"),
    font("Helvetica-Bold"),
  ];
  pages.forEach((page, i) => {
    const body = page.join("\n");
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.w} ${PAGE.h}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
      `<< /Length ${body.length} >>\nstream\n${body}\nendstream`,
    );
  });
  const parts = ["%PDF-1.4\n"];
  let length = parts[0]!.length;
  const offsets = objects.map((o, i) => {
    const at = length;
    const s = `${i + 1} 0 obj\n${o}\nendobj\n`;
    parts.push(s);
    length += s.length;
    return at;
  });
  parts.push(
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`,
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF`,
  );
  return new Blob([latin1(parts.join(""))], { type: "application/pdf" });
}

/* ---------- Excel ---------- */

const xml = (s: string) =>
  s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const colName = (i: number): string => (i < 26 ? "" : colName(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));

function toXlsx(business: string, report: Report): Blob {
  // Styles: 0 plain, 1 heading, 2 table header, 3 number, 4 bold, 5 bold number.
  const cell = (v: Cell, r: number, c: number, style: number) => {
    const at = `r="${colName(c)}${r}" s="${style}"`;
    return typeof v === "number" ? `<c ${at}><v>${Math.round(v)}</v></c>` : `<c ${at} t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
  };
  const row = (r: number, cells: Cell[], style: (v: Cell, i: number) => number) =>
    `<row r="${r}">${cells.map((v, i) => cell(v, r, i, style(v, i))).join("")}</row>`;
  const sheet = (cols: number[], rows: string[], frozen: boolean, filter = "") =>
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    (frozen ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` : "") +
    `<cols>${cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` +
    `<sheetData>${rows.join("")}</sheetData>${filter}</worksheet>`;

  const sheets = [
    {
      name: "Overview",
      body: sheet(
        [26, 26],
        [
          row(1, [`${business}: ${report.title}`], () => 1),
          row(2, [report.period], () => 0),
          row(3, ["Demo data"], () => 0),
          ...report.cards.map(([l, v], i) => row(5 + i, [l, v], (_, c) => (c ? 4 : 0))),
        ],
        false,
      ),
    },
    ...report.tables.map((t) => {
      const last = `${colName(t.columns.length - 1)}${t.rows.length + 1}`;
      return {
        name: t.title.replace(/[\\/?*[\]:]/g, " ").slice(0, 31),
        body: sheet(
          t.columns.map((c, i) => Math.min(60, Math.max(c.label.length + 4, ...t.rows.slice(0, 500).map((r) => String(r[i] ?? "").length + 2)))),
          [
            row(1, t.columns.map((c) => c.label), () => 2),
            ...t.rows.map((r, i) => row(i + 2, r, (v) => (typeof v === "number" ? 3 : 0))),
            ...(t.total && t.rows.length ? [row(t.rows.length + 2, t.total, (v) => (typeof v === "number" ? 5 : 4))] : []),
          ],
          true,
          `<autoFilter ref="A1:${last}"/>`,
        ),
      };
    }),
  ];

  const head = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`;
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const pkg = "http://schemas.openxmlformats.org/package/2006";
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const type = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const files: [string, string][] = [
    [
      "[Content_Types].xml",
      `${head}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}.worksheet+xml"/>`).join("")}</Types>`,
    ],
    ["_rels/.rels", `${head}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    [
      "xl/workbook.xml",
      `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${sheets.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `${head}<Relationships xmlns="${pkg}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    ],
    [
      "xl/styles.xml",
      `${head}<styleSheet xmlns="${main}"><fonts count="4"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="15"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF141717"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="3" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    ],
    ...sheets.map((s, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, s.body]),
  ];
  return new Blob([zip(files)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(data: Uint8Array) {
  let c = 0xffffffff;
  for (const b of data) c = CRC[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A plain, uncompressed zip, which is all an .xlsx file needs to be. */
function zip(files: [string, string][]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const bytes = (fields: [number, 2 | 4][]) => {
    const b = new DataView(new ArrayBuffer(fields.reduce((s, [, n]) => s + n, 0)));
    let at = 0;
    for (const [v, n] of fields) {
      if (n === 2) b.setUint16(at, v, true);
      else b.setUint32(at, v, true);
      at += n;
    }
    return new Uint8Array(b.buffer);
  };
  for (const [path, body] of files) {
    const name = enc.encode(path);
    const data = enc.encode(body);
    // Version, UTF-8 names, stored, a fixed date (1 Jan 2026), then checksum and sizes.
    const common: [number, 2 | 4][] = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [0x5c21, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]];
    const local = bytes([[0x04034b50, 4], ...common]);
    parts.push(local, name, data);
    central.push(bytes([[0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]), name);
    offset += local.length + name.length + data.length;
  }
  const size = central.reduce((s, p) => s + p.length, 0);
  const all = [...parts, ...central, bytes([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [offset, 4], [0, 2]])];
  const out = new Uint8Array(offset + size + 22);
  let at = 0;
  for (const p of all) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
