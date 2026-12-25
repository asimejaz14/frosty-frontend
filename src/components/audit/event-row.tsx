"use client";

import {
  ArrowsDownUp,
  CheckCircle,
  CurrencyCircleDollar,
  ForkKnife,
  GearSix,
  type Icon,
  IdentificationBadge,
  Key,
  MinusCircle,
  PlusCircle,
  Prohibit,
  Receipt,
  SignIn,
  SignOut,
  Tag,
  UserPlus,
  UserSwitch,
  PencilSimple,
  Trash,
} from "@phosphor-icons/react";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import type { AuditEvent, AuditEventType } from "@/lib/types";

export const EVENT_META: Record<AuditEventType, { label: string; icon: Icon; tone: string }> = {
  "order.created": { label: "Order created", icon: Receipt, tone: "text-ink-2 bg-surface-3" },
  "item.added": { label: "Item added", icon: PlusCircle, tone: "text-ink-2 bg-surface-3" },
  "item.quantity_changed": { label: "Quantity changed", icon: ArrowsDownUp, tone: "text-ink-2 bg-surface-3" },
  "item.removed": { label: "Item removed", icon: MinusCircle, tone: "text-danger bg-danger-soft" },
  "item.price_changed": { label: "Price changed", icon: Tag, tone: "text-accent-text bg-accent-soft" },
  "payment.recorded": { label: "Payment recorded", icon: CurrencyCircleDollar, tone: "text-success bg-success-soft" },
  "order.completed": { label: "Order completed", icon: CheckCircle, tone: "text-success bg-success-soft" },
  "order.cancelled": { label: "Order cancelled", icon: Prohibit, tone: "text-danger bg-danger-soft" },
  "order.updated": { label: "Customer or table changed", icon: PencilSimple, tone: "text-ink-2 bg-surface-3" },
  "order.discarded": { label: "Empty order discarded", icon: Trash, tone: "text-ink-2 bg-surface-3" },
  "order.service_charge_changed": { label: "Service charge changed", icon: Tag, tone: "text-accent-text bg-accent-soft" },
  "customer.created": { label: "Customer created", icon: UserPlus, tone: "text-ink-2 bg-surface-3" },
  "customer.updated": { label: "Customer updated", icon: UserSwitch, tone: "text-ink-2 bg-surface-3" },
  "menu.created": { label: "Menu item created", icon: ForkKnife, tone: "text-ink-2 bg-surface-3" },
  "menu.updated": { label: "Menu updated", icon: ForkKnife, tone: "text-ink-2 bg-surface-3" },
  "menu.deleted": { label: "Menu item deleted", icon: Trash, tone: "text-danger bg-danger-soft" },
  "settings.updated": { label: "Settings updated", icon: GearSix, tone: "text-ink-2 bg-surface-3" },
  "auth.signed_in": { label: "Signed in", icon: SignIn, tone: "text-ink-2 bg-surface-3" },
  "auth.signed_out": { label: "Signed out", icon: SignOut, tone: "text-ink-2 bg-surface-3" },
  "auth.password_changed": { label: "Password changed", icon: Key, tone: "text-warning bg-warning-soft" },
  "staff.created": { label: "Staff account added", icon: IdentificationBadge, tone: "text-ink-2 bg-surface-3" },
  "staff.updated": { label: "Staff account updated", icon: IdentificationBadge, tone: "text-ink-2 bg-surface-3" },
  "staff.password_reset": { label: "Password reset", icon: Key, tone: "text-warning bg-warning-soft" },
};

const isNum = (s?: string) => !!s && /^\d+$/.test(s);
const money = (s?: string) => (isNum(s) ? `Rs ${formatNumber(Number(s))}` : s);

/** One readable sentence for an audit event. */
export function describe(e: AuditEvent): { main: string; change?: [string | undefined, string | undefined] } {
  switch (e.type) {
    case "order.created":
      return { main: e.details ? `Opened for ${e.details}` : "Opened" };
    case "item.added":
      return { main: e.next ?? "Item added" };
    case "item.quantity_changed":
      return { main: e.details ?? "Quantity", change: [e.prev, e.next] };
    case "item.removed":
      return { main: `${e.prev ?? "Item"} removed${e.details ? `, ${e.details}` : ""}` };
    case "item.price_changed":
      return { main: e.details ?? "Price", change: [money(e.prev), money(e.next)] };
    case "payment.recorded":
      return {
        main: `${money(e.next)} via ${(e.details ?? "payment").replace(/received (\d+)/, (_, n) => `received Rs ${formatNumber(Number(n))}`)}`,
      };
    case "order.completed":
      return { main: "" };
    case "order.updated":
      return { main: "", change: [e.prev, e.next] };
    case "order.service_charge_changed":
      return { main: "", change: [money(e.prev), money(e.next)] };
    case "order.discarded":
      return { main: "Removed before anything was added" };
    case "order.cancelled":
      return { main: e.details ? `Reason: ${e.details}` : "No reason given" };
    case "customer.created":
      return { main: e.entityLabel };
    case "auth.signed_in":
      return { main: e.details ? `${e.entityLabel}, ${e.details.toLowerCase()}` : e.entityLabel };
    case "auth.signed_out":
    case "auth.password_changed":
      return { main: e.entityLabel };
    case "staff.created":
      return { main: `${e.entityLabel} (${e.next})` };
    case "staff.updated":
      return { main: `${e.entityLabel}: ${e.details ?? "updated"}` };
    case "staff.password_reset":
      return { main: `For ${e.entityLabel}; their open sessions were signed out` };
    case "settings.updated":
      // Tables renamed or reordered: the counts read the same before and after, so the details say what happened.
      if (e.details && e.prev === e.next) return { main: e.details };
      return { main: e.entityLabel, change: [e.prev, e.next] };
    default:
      return { main: e.entityLabel, change: e.prev || e.next ? [e.prev, e.next] : undefined };
  }
}

export function EventIcon({ type, className }: { type: AuditEventType; className?: string }) {
  const m = EVENT_META[type];
  return (
    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", m.tone, className)}>
      <m.icon weight="bold" className="size-4" />
    </span>
  );
}

/** An empty value, shown as a dash: missing, or the log's own "None" ("None", "section: none"). */
function blank(v: string | null | undefined) {
  if (!v || /^none$/i.test(v.trim())) return "—";
  return v.replace(/(:\s*)none\b/gi, "$1—");
}

export function Change({ change }: { change?: [string | undefined, string | undefined] }) {
  if (!change) return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px]">
      <span className="tabular text-ink-3 line-through decoration-ink-3/40">{blank(change[0])}</span>
      <span aria-hidden className="text-ink-3">to</span>
      <span className="tabular font-medium text-ink">{blank(change[1])}</span>
    </span>
  );
}
