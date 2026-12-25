/** Table areas: how the restaurant's tables are grouped when staff pick one. */
import type { TableArea } from "./types";

/** An order stores its table, area included, in up to this many characters. */
export const MAX_TABLE_NAME = 20;

const numbered = (count: number) => Array.from({ length: count }, (_, i) => String(i + 1));

/** Used until the restaurant saves its own. Every area has its own table 1. */
export const DEFAULT_TABLE_AREAS: TableArea[] = [
  { id: "main", name: "Main Hall", tables: numbered(14) },
  { id: "inside", name: "Inside", tables: numbered(12) },
  { id: "outside", name: "Outside", tables: numbered(6) },
];

const clean = (s: string) => s.trim().replace(/\s+/g, " ");
const same = (a: string, b: string) => clean(a).toLowerCase() === clean(b).toLowerCase();

export const cleanAreas = (areas: TableArea[]): TableArea[] =>
  areas.map((a) => ({ id: a.id, name: clean(a.name), tables: a.tables.map(clean) }));

/**
 * What an order stores for a table: "Inside 5". The area is part of it because
 * each area starts at 1, so "5" alone could be any of them.
 */
export const orderTable = (area: Pick<TableArea, "name">, table: string) => `${clean(area.name)} ${clean(table)}`;

export const hasTable = (area: TableArea, table: string) => area.tables.some((t) => same(t, table));

/** Whether an order's table is one of the listed ones, not one typed by hand. */
export const isListed = (areas: TableArea[], table: string) => areas.some((a) => a.tables.some((t) => orderTable(a, t) === table));

/** What is wrong with these areas, in words for staff, or null when they can be saved. */
export function checkAreas(areas: TableArea[]): string | null {
  if (!areas.length) return "Keep at least one area";
  const names: string[] = [];
  const tables = new Set<string>();
  for (const a of areas) {
    if (!clean(a.name)) return "Every area needs a name";
    if (names.some((n) => same(n, a.name))) return `There are two areas called "${clean(a.name)}"`;
    names.push(a.name);
    for (const t of a.tables) {
      if (!clean(t)) return "Every table needs a number or name";
      const full = orderTable(a, t);
      if (full.length > MAX_TABLE_NAME) return `"${full}" is too long. The area and table can be up to ${MAX_TABLE_NAME} characters together`;
      if (tables.has(full.toLowerCase())) return `${full} is listed twice`;
      tables.add(full.toLowerCase());
    }
  }
  return null;
}

/** One more than the area's highest table number. */
export function nextTableNumber(area: TableArea) {
  const used = area.tables.filter((t) => /^\d+$/.test(t)).map(Number);
  return String(Math.max(0, ...used) + 1);
}

/** "Main Hall: 14 tables, Inside: 12 tables", for the audit log. */
export const describeAreas = (areas: TableArea[]) =>
  areas.map((a) => `${a.name}: ${a.tables.length} ${a.tables.length === 1 ? "table" : "tables"}`).join(", ");
