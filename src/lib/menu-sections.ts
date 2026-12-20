import type { MenuItem } from "./types";

export const OTHER_SECTION = "Other";

/** The menu section of a food or drink item ("Pizza", "Shakes"); items without one go under "Other". */
export function sectionOf(m: MenuItem): string {
  return m.section?.trim() || OTHER_SECTION;
}

export interface MenuSection {
  name: string;
  items: MenuItem[];
}

/** True when two section names are the same section ("pizza" and "Pizza"). */
export const sameSection = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Items grouped by section, ignoring case (the first spelling seen names the
 * group): sections A to Z with "Other" last, items kept in the given order.
 */
export function groupBySection(items: MenuItem[]): MenuSection[] {
  const map = new Map<string, MenuSection>();
  for (const m of items) {
    const s = sectionOf(m);
    const group = map.get(s.toLowerCase());
    if (group) group.items.push(m);
    else map.set(s.toLowerCase(), { name: s, items: [m] });
  }
  return [...map.values()]
    .sort((a, b) => (a.name === OTHER_SECTION ? 1 : b.name === OTHER_SECTION ? -1 : a.name.localeCompare(b.name)));
}
