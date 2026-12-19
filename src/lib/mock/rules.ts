/**
 * Pure business rules shared by the mock backend and the UI.
 * When the real API is live these stay useful for optimistic previews.
 */
import type { MenuItem, Order } from "../types";

/** Normalised, order-independent key for a flavor combination (PRD 6.3). */
export const comboKeyOf = (flavorIds: string[]) => [...new Set(flavorIds)].sort().join("+");

/** "Mint + Paan" style label, alphabetised so equal combos read the same. */
export const comboName = (names: string[]) =>
  [...names].sort((a, b) => a.localeCompare(b)).join(" + ");

/**
 * Default serving price for a configured shisha: the highest selected
 * flavor price. The flavor prices are NOT summed (PRD 6.4); the actual
 * selling price can still be edited on the order.
 */
export const shishaPriceFor = (flavors: Pick<MenuItem, "basePrice">[]) =>
  flavors.reduce((max, f) => Math.max(max, f.basePrice), 0);

export function recalc(order: Order) {
  for (const i of order.items) i.lineTotal = i.unitPrice * i.quantity;
  order.subtotal = order.items.reduce((s, i) => s + i.lineTotal, 0);
  order.total = order.subtotal;
  return order;
}
