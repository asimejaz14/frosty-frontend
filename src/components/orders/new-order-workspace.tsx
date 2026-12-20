"use client";

import { ArrowLeft, Info, ShoppingBagOpen, Trash, Wallet, X } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState, Money, Panel } from "@/components/ui/data";
import { comboName } from "@/lib/mock/rules";
import { fadeUp, staggerParent } from "@/lib/motion";
import { useMenu, useStartOrder } from "@/lib/queries";
import type { AddItemInput, MenuItem, NewOrderInput } from "@/lib/types";
import { MenuPicker, type AddItem } from "./menu-picker";
import { OrderDetailsFields, type Who } from "./order-details";

/**
 * A new order, before it is saved. Staff add the customer or table and the
 * first item in any order; the order is saved together with that first item,
 * so leaving now records nothing.
 */
export function NewOrderWorkspace() {
  const router = useRouter();
  const menu = useMenu();
  const start = useStartOrder();
  const [who, setWho] = useState<Who | null>(null);
  const [table, setTable] = useState<string | null>(null);
  /** An item tapped before the order had a customer or table. */
  const [pending, setPending] = useState<AddItemInput | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const ready = !!who || !!table;
  const pendingLabel = pending ? labelOf(pending, menu.data ?? []) : null;

  function save(item: AddItemInput, w: Who | null, t: string | null, done?: () => void) {
    if (start.isPending) return;
    const order: NewOrderInput = {
      customerId: w?.kind === "existing" ? w.id : undefined,
      newCustomerName: w?.kind === "new" ? w.name : undefined,
      tableNumber: t ?? undefined,
    };
    start.mutate(
      { order, item },
      {
        onSuccess: (o) => {
          done?.();
          router.replace(`/orders/${o.id}`);
        },
        onError: (e) => {
          // The order was saved but the item wasn't: open the order so staff can try again.
          const id = (e as { orderId?: string }).orderId;
          if (id) router.replace(`/orders/${id}`);
        },
      },
    );
  }

  const add: AddItem = (input, done) => {
    if (!ready) {
      setPending(input);
      topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    save(input, who, table, done);
  };

  function leave() {
    if (window.history.length > 1) router.back();
    else router.push("/orders");
  }

  return (
    <motion.div variants={staggerParent(0.05)} initial="hidden" animate="show" className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_440px]">
      <div className="flex min-w-0 flex-col gap-5">
        <motion.header variants={fadeUp} ref={topRef} className="flex scroll-mt-24 flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            <button type="button" onClick={leave} className="group mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-ink-3 hover:text-ink">
              <ArrowLeft weight="bold" className="size-3.5 transition-transform group-hover:-translate-x-0.5" />
              Back
            </button>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-[30px] font-semibold leading-none tracking-[-0.03em] sm:text-[34px]">New order</h1>
              <span className="rounded-full border border-dashed border-line-strong px-2.5 py-1 text-xs font-medium text-ink-3">
                {start.isPending ? "Saving…" : "Not saved yet"}
              </span>
            </div>
            <div className="mt-4">
              <OrderDetailsFields
                customerName={who?.name ?? null}
                table={table}
                allowEmpty
                busy={start.isPending}
                attention={!!pending && !ready}
                onCustomer={(w) => {
                  setWho(w);
                  if (w && pending) save(pending, w, table);
                }}
                onTable={(t) => {
                  setTable(t);
                  if (t && pending) save(pending, who, t);
                }}
              />
            </div>
            <AnimatePresence initial={false} mode="wait">
              <motion.p
                key={pending && !ready ? "needed" : ready ? "ready" : "hint"}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                role={pending && !ready ? "alert" : undefined}
                className={pending && !ready ? "mt-3 flex items-start gap-2 text-sm font-medium text-accent-text" : "mt-3 flex items-start gap-2 text-[13px] text-ink-3"}
              >
                <Info weight="bold" className="mt-0.5 size-4 shrink-0" />
                {pending && !ready
                  ? `Add a customer name or a table to save this order. ${pendingLabel} goes on the ticket as soon as you do.`
                  : ready
                    ? "The order is saved when you add the first item."
                    : "Add a customer name or a table. Either one is enough."}
              </motion.p>
            </AnimatePresence>
          </div>
          <Button variant="ghost" icon={<Trash weight="bold" />} onClick={leave} className="self-start" title="Nothing has been saved, so nothing is recorded">
            Discard
          </Button>
        </motion.header>
        <motion.div variants={fadeUp}>
          <Panel className="p-4 sm:p-6">
            <MenuPicker items={[]} onAdd={add} adding={start.isPending} />
          </Panel>
        </motion.div>
      </div>

      {/* Phones and tablets have no ticket column: show the waiting item above the tab bar. */}
      <AnimatePresence>
        {pending && !ready && (
          <motion.div
            key="waiting"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16, transition: { duration: 0.15 } }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-x-0 bottom-[calc(68px+env(safe-area-inset-bottom))] z-20 px-3 pb-3 lg:hidden"
          >
            <div className="mx-auto flex h-14 w-full max-w-md items-center gap-2 rounded-full bg-ink pl-5 pr-2 text-bg shadow-lg">
              <button
                type="button"
                onClick={() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                className="min-w-0 flex-1 text-left"
              >
                <span className="block truncate text-sm font-medium">{pendingLabel}</span>
                <span className="block truncate text-xs text-bg/60">Waiting for a name or table. Tap to add one.</span>
              </button>
              <button
                type="button"
                onClick={() => setPending(null)}
                aria-label="Remove waiting item"
                className="press flex size-10 shrink-0 items-center justify-center rounded-full bg-bg/10 hover:bg-bg/20"
              >
                <X weight="bold" className="size-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {pending && !ready && <div aria-hidden className="h-16 lg:hidden" />}

      <motion.aside variants={fadeUp} className="hidden lg:sticky lg:top-[88px] lg:block">
        <Panel className="flex h-[calc(100dvh-120px)] max-h-[860px] min-h-[480px] flex-col overflow-hidden">
          <div className="flex items-center justify-between px-5 pt-5">
            <h2 className="text-[15px] font-semibold">Ticket</h2>
            <span className="text-xs text-ink-3">Not saved yet</span>
          </div>
          <div className="flex-1 px-5 py-2">
            {pending ? (
              <div className="mt-2 flex items-start gap-3 rounded-[14px] border border-dashed border-accent/50 bg-accent-soft/40 p-3.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{pendingLabel}</p>
                  <p className="mt-1 text-xs text-ink-2">Waiting for a customer name or table.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPending(null)}
                  aria-label="Remove waiting item"
                  className="press flex size-8 items-center justify-center rounded-full text-ink-3 hover:bg-surface-3 hover:text-ink"
                >
                  <X weight="bold" className="size-3.5" />
                </button>
              </div>
            ) : (
              <EmptyState icon={<ShoppingBagOpen />} title="Ticket is empty" body="Tap menu items or build a shisha to add them here." className="py-10" />
            )}
          </div>
          <div className="border-t border-line bg-surface-2/50 px-5 pb-5 pt-4">
            <div className="flex justify-between text-sm text-ink-2">
              <span>Subtotal, 0 items</span>
              <Money value={0} />
            </div>
            <Button variant="accent" size="xl" className="mt-4 w-full" disabled icon={<Wallet weight="bold" />}>
              Take payment
            </Button>
          </div>
        </Panel>
      </motion.aside>
    </motion.div>
  );
}

function labelOf(input: AddItemInput, menu: MenuItem[]) {
  const name = (id: string) => menu.find((m) => m.id === id)?.name ?? "";
  if (input.kind === "menu") return `${input.quantity} × ${name(input.menuItemId) || "Item"}`;
  return `${input.quantity} × Shisha: ${comboName(input.flavorIds.map(name).filter(Boolean))}`;
}
