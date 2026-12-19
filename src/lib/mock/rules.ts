/**
 * Pure business rules shared by the mock backend and the UI.
 * When the real API is live these stay useful for previews.
 */
import type { MenuItem, Order, ShishaTierId } from "../types";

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

export function recalc(order: Order) {
  for (const i of order.items) i.lineTotal = i.unitPrice * i.quantity;
  order.subtotal = order.items.reduce((s, i) => s + i.lineTotal, 0);
  order.total = order.subtotal;
  return order;
}
