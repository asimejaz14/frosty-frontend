/**
 * Pure business rules shared by the mock backend and the UI.
 * When the real API is live these stay useful for previews.
 */
import type { MenuItem, MenuItemInput, Order, ShishaTierId } from "../types";

/** A shisha can mix up to this many flavors, all of the same type. */
export const MAX_FLAVORS = 3;

/** Normalised, order-independent key for a flavor combination (PRD 6.3). */
export const comboKeyOf = (flavorIds: string[]) => [...new Set(flavorIds)].sort().join("+");

/** "Mint + Paan" style label, alphabetised so equal combos read the same. */
export const comboName = (names: string[]) =>
  [...names].sort((a, b) => a.localeCompare(b)).join(" + ");

/**
 * Checks a flavor selection for one shisha. Returns the shared type, or a
 * message for staff explaining what's wrong.
 */
export function checkFlavors(flavors: Pick<MenuItem, "shishaTier">[]): { tier: ShishaTierId } | { error: string } {
  if (!flavors.length) return { error: "Choose at least one flavor" };
  if (flavors.length > MAX_FLAVORS) return { error: `A shisha can have up to ${MAX_FLAVORS} flavors` };
  const tiers = new Set(flavors.map((f) => f.shishaTier ?? "normal"));
  if (tiers.size > 1) return { error: "All flavors in one shisha must be the same type: all Normal or all Premium" };
  return { tier: [...tiers][0] as ShishaTierId };
}

/** The usual service charge for a bill: Rs 100 below 5,000, Rs 200 below 10,000, Rs 300 from there. */
export function usualServiceCharge(subtotal: number) {
  if (subtotal <= 0) return 0;
  if (subtotal < 5000) return 100;
  return subtotal < 10000 ? 200 : 300;
}

const nameKey = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * An item that already has this name. Names are compared without case or extra
 * spaces, within a category; a flavor can be in both Normal and Premium.
 */
export function findDuplicate(
  menu: MenuItem[],
  item: Pick<MenuItemInput, "categoryId" | "name" | "shishaTier">,
  ownId?: string,
): MenuItem | undefined {
  const key = nameKey(item.name);
  if (!key) return undefined;
  return menu.find(
    (m) =>
      m.id !== ownId &&
      m.categoryId === item.categoryId &&
      nameKey(m.name) === key &&
      (item.categoryId !== "shisha" || (m.shishaTier ?? "normal") === (item.shishaTier ?? "normal")),
  );
}

export function duplicateMessage(d: MenuItem) {
  if (d.categoryId !== "shisha") return `"${d.name}" is already on the menu`;
  return `"${d.name}" is already a ${d.shishaTier === "premium" ? "Premium" : "Normal"} flavor`;
}

export function recalc(order: Order) {
  for (const i of order.items) i.lineTotal = i.unitPrice * i.quantity;
  order.subtotal = order.items.reduce((s, i) => s + i.lineTotal, 0);
  // An amount staff set stays; otherwise it follows the bill.
  if (!order.serviceChargeEdited) order.serviceCharge = usualServiceCharge(order.subtotal);
  order.total = order.subtotal + (order.serviceCharge ?? 0);
  return order;
}
