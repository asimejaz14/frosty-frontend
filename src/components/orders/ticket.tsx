"use client";

import { PencilSimple, ShoppingBagOpen, Trash } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AnimatedNumber, EmptyState, Money } from "@/components/ui/data";
import { Stepper } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { formatNumber, formatTime } from "@/lib/format";
import { listItem, spring } from "@/lib/motion";
import { useOrderAction, useShishaTiers } from "@/lib/queries";
import type { Order, OrderItem } from "@/lib/types";
import { useOnChange } from "@/lib/hooks";

/** Ticket lines; editable while the order is running, read-only afterwards. */
export function TicketLines({ order }: { order: Order }) {
  const editable = order.status === "running";
  if (!order.items.length)
    return (
      <EmptyState
        icon={<ShoppingBagOpen />}
        title="Ticket is empty"
        body={editable ? "Tap menu items or build a shisha to add them here." : "This order had no items."}
        className="py-10"
      />
    );
  return (
    <ul className="flex flex-col">
      <AnimatePresence initial={false}>
        {order.items.map((line) => (
          <motion.li key={line.id} layout="position" transition={spring.layout} {...listItem} className="border-b border-line/70 last:border-0">
            <Line order={order} line={line} editable={editable} />
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

function Line({ order, line, editable }: { order: Order; line: OrderItem; editable: boolean }) {
  const action = useOrderAction(order.id);
  const tiers = useShishaTiers();
  const adjusted = line.unitPrice !== line.basePrice;
  const [editing, setEditing] = useState(false);
  const tierName = line.kind === "shisha" ? (tiers.data?.find((t) => t.id === line.shishaTier)?.name ?? (line.shishaTier === "premium" ? "Premium" : "Normal")) : null;

  function remove() {
    action.mutate(
      { type: "remove", lineId: line.id },
      {
        onSuccess: () =>
          toast(`Removed ${line.kind === "shisha" ? `${tierName} shisha: ${line.name}` : line.name}`, {
            description: "Logged in the audit history.",
            action: {
              label: "Undo",
              onClick: () =>
                action.mutate({
                  type: "add",
                  input:
                    line.kind === "shisha"
                      ? { kind: "shisha", flavorIds: line.flavors!.map((f) => f.flavorId), quantity: line.quantity, unitPrice: line.unitPrice }
                      : { kind: "menu", menuItemId: line.menuItemId!, quantity: line.quantity, unitPrice: line.unitPrice },
                }),
            },
          }),
      },
    );
  }

  return (
    <div className="group flex flex-col gap-2.5 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {line.kind === "shisha" && <p className="text-[11px] font-medium text-accent-text">{tierName} shisha</p>}
          <p className="text-[15px] font-medium leading-snug">{line.name}</p>
          <p className="mt-0.5 text-xs text-ink-3">Added {formatTime(line.addedAt)}</p>
        </div>
        <button
          type="button"
          disabled={!editable}
          onClick={() => setEditing(true)}
          title={editable ? "Change the price" : undefined}
          className={cn("shrink-0 rounded-lg pt-0.5 text-right text-[15px] font-semibold", editable && "-mr-1.5 px-1.5 hover:bg-surface-2")}
        >
          <span className="tabular">
            <span className="mr-0.5 text-[0.72em] font-medium opacity-55">Rs</span>
            <AnimatedNumber value={line.lineTotal} />
          </span>
        </button>
      </div>
      <div className="flex items-center justify-between gap-3">
        <PriceEditor
          line={line}
          editable={editable}
          adjusted={adjusted}
          editing={editing}
          setEditing={setEditing}
          onSave={(p) => action.mutate({ type: "price", lineId: line.id, unitPrice: p })}
        />
        {editable ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={remove}
              aria-label={`Remove ${line.name}`}
              title="Remove from ticket"
              className="press flex size-8 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-danger-soft hover:text-danger"
            >
              <Trash className="size-4" />
            </button>
            <Stepper size="sm" value={line.quantity} onChange={(q) => action.mutate({ type: "qty", lineId: line.id, quantity: q })} />
          </div>
        ) : (
          <span className="tabular text-sm text-ink-2">Qty {line.quantity}</span>
        )}
      </div>
    </div>
  );
}

/** Inline selling-price edit (PRD 7.1): no separate discount flow. */
function PriceEditor({
  line,
  editable,
  adjusted,
  editing,
  setEditing,
  onSave,
}: {
  line: OrderItem;
  editable: boolean;
  adjusted: boolean;
  editing: boolean;
  setEditing: (e: boolean) => void;
  onSave: (p: number) => void;
}) {
  const [text, setText] = useState(String(line.unitPrice));
  const ref = useRef<HTMLInputElement>(null);
  useOnChange(editing, (e) => e && setText(String(line.unitPrice)));
  useEffect(() => {
    if (editing) requestAnimationFrame(() => ref.current?.select());
  }, [editing]);

  const commit = () => {
    const n = Number(text);
    setEditing(false);
    if (text !== "" && Number.isFinite(n) && n >= 0 && n !== line.unitPrice) onSave(Math.round(n));
  };

  if (editing)
    return (
      <span className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-ink-3">Rs</span>
        <input
          ref={ref}
          inputMode="numeric"
          aria-label="Selling price"
          value={text}
          onChange={(e) => setText(e.target.value.replace(/[^\d]/g, ""))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setEditing(false);
          }}
          className="tabular h-8 w-28 rounded-full border border-accent bg-surface pl-8 pr-3 text-sm font-semibold shadow-[0_0_0_4px_var(--accent-soft)] outline-none"
        />
      </span>
    );

  return (
    <button
      type="button"
      disabled={!editable}
      onClick={() => setEditing(true)}
      aria-label={editable ? `Change price, now Rs ${formatNumber(line.unitPrice)} each` : undefined}
      title={editable ? "Change the price for this item" : undefined}
      className={cn(
        "flex h-8 items-center gap-2 rounded-full text-sm transition-colors",
        editable && "press border border-line px-3 hover:border-line-strong hover:bg-surface-2",
        !editable && "cursor-default",
      )}
    >
      <span className="tabular">
        <span className={cn("font-medium", adjusted ? "text-accent-text" : "text-ink-2")}>Rs {formatNumber(line.unitPrice)}</span>
        <span className="text-ink-3"> each</span>
      </span>
      {adjusted && <span className="tabular text-xs text-ink-3 line-through">Rs {formatNumber(line.basePrice)}</span>}
      {editable && <PencilSimple weight="bold" className="size-3.5 text-ink-3" />}
    </button>
  );
}

export function TicketTotals({ order, className }: { order: Order; className?: string }) {
  const qty = order.items.reduce((s, i) => s + i.quantity, 0);
  const base = order.items.reduce((s, i) => s + i.basePrice * i.quantity, 0);
  const adj = order.subtotal - base;
  return (
    <div className={cn("flex flex-col gap-1.5 text-sm", className)}>
      <div className="flex justify-between text-ink-2">
        <span>Subtotal, {qty} {qty === 1 ? "item" : "items"}</span>
        <Money value={order.subtotal} />
      </div>
      {adj !== 0 && (
        <div className="flex justify-between text-ink-2">
          <span>Price changes vs menu</span>
          <span className={cn("tabular", adj < 0 ? "text-accent-text" : "")}>
            {adj < 0 ? "−" : "+"}Rs {formatNumber(Math.abs(adj))}
          </span>
        </div>
      )}
      <div className="mt-2 flex items-baseline justify-between border-t border-line pt-3">
        <span className="font-medium">Total</span>
        <span className="tabular text-[28px] font-semibold leading-none tracking-[-0.03em]">
          <span className="mr-1 text-sm font-medium text-ink-3">Rs</span>
          <AnimatedNumber value={order.total} />
        </span>
      </div>
    </div>
  );
}
