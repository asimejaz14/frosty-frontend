"use client";

import { ArrowCounterClockwise, Check, Plus, Wind } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useDeferredValue, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Money, Skeleton } from "@/components/ui/data";
import { SearchInput, Segmented, Stepper } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { comboKeyOf, comboName, shishaPriceFor } from "@/lib/mock/rules";
import { ease, spring } from "@/lib/motion";
import { useMenu, useOrderAction } from "@/lib/queries";
import type { CategoryId, MenuItem, Order } from "@/lib/types";

const TABS: { value: CategoryId; label: string }[] = [
  { value: "shisha", label: "Shisha" },
  { value: "food", label: "Food" },
  { value: "beverage", label: "Drinks" },
];

export function MenuPicker({ order }: { order: Order }) {
  const [tab, setTab] = useState<CategoryId>("shisha");
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim().toLowerCase());
  const menu = useMenu();

  const inTicket = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of order.items) if (i.menuItemId) m.set(i.menuItemId, (m.get(i.menuItemId) ?? 0) + i.quantity);
    return m;
  }, [order.items]);

  const results = q ? (menu.data ?? []).filter((m) => m.name.toLowerCase().includes(q) && m.categoryId !== "shisha") : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Segmented ariaLabel="Menu category" value={tab} onChange={(t) => { setTab(t); setSearch(""); }} options={TABS} />
        <SearchInput value={search} onChange={setSearch} placeholder="Search food and drinks" className="sm:w-64" />
      </div>

      {menu.isPending ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-[92px] rounded-[16px]" />)}
        </div>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={results ? "search" : tab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: ease.out }}
          >
            {results ? (
              results.length ? (
                <ItemGrid items={results} order={order} inTicket={inTicket} />
              ) : (
                <p className="py-12 text-center text-sm text-ink-3">No food or drinks match “{search}”.</p>
              )
            ) : tab === "shisha" ? (
              <ShishaBuilder flavors={(menu.data ?? []).filter((m) => m.categoryId === "shisha")} order={order} />
            ) : (
              <ItemGrid items={(menu.data ?? []).filter((m) => m.categoryId === tab)} order={order} inTicket={inTicket} />
            )}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}

function ItemGrid({ items, order, inTicket }: { items: MenuItem[]; order: Order; inTicket: Map<string, number> }) {
  const action = useOrderAction(order.id);
  const [flash, setFlash] = useState<string | null>(null);
  return (
    <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
      {items.map((m) => {
        const count = inTicket.get(m.id) ?? 0;
        return (
          <li key={m.id}>
            <button
              type="button"
              disabled={!m.available}
              onClick={() => {
                setFlash(m.id);
                action.mutate({ type: "add", input: { kind: "menu", menuItemId: m.id, quantity: 1 } });
                setTimeout(() => setFlash((f) => (f === m.id ? null : f)), 450);
              }}
              className={cn(
                "press group relative flex h-[92px] w-full flex-col justify-between overflow-hidden rounded-[16px] border p-3.5 text-left transition-[border-color,background-color,box-shadow] duration-200",
                m.available
                  ? "border-line bg-surface hover:border-line-strong hover:shadow-md"
                  : "border-dashed border-line bg-transparent",
                count > 0 && "border-ink/30",
              )}
            >
              <span className={cn("line-clamp-2 pr-6 text-sm font-medium leading-snug", !m.available && "text-ink-3")}>{m.name}</span>
              <span className="flex items-end justify-between">
                {m.available ? (
                  <Money value={m.basePrice} className="text-sm text-ink-2" />
                ) : (
                  <span className="text-xs text-ink-3">Unavailable</span>
                )}
                {m.available && (
                  <Plus
                    weight="bold"
                    className="size-4 text-ink-3 opacity-0 transition-all duration-200 group-hover:opacity-100 group-hover:text-ink"
                  />
                )}
              </span>
              <AnimatePresence>
                {count > 0 && (
                  <motion.span
                    key="count"
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={spring.snappy}
                    className="tabular absolute right-2.5 top-2.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-ink px-1.5 text-xs font-semibold text-bg"
                  >
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span key={count} initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 8, opacity: 0 }} transition={{ duration: 0.16 }}>
                        {count}
                      </motion.span>
                    </AnimatePresence>
                  </motion.span>
                )}
              </AnimatePresence>
              <AnimatePresence>
                {flash === m.id && (
                  <motion.span
                    aria-hidden
                    initial={{ opacity: 0.5 }}
                    animate={{ opacity: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.45 }}
                    className="pointer-events-none absolute inset-0 bg-accent-soft"
                  />
                )}
              </AnimatePresence>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Configure one shisha: pick flavors, confirm price and quantity, add. */
function ShishaBuilder({ flavors, order }: { flavors: MenuItem[]; order: Order }) {
  const action = useOrderAction(order.id);
  const [selected, setSelected] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  const [priceText, setPriceText] = useState<string | null>(null);

  const chosen = selected.map((id) => flavors.find((f) => f.id === id)!).filter(Boolean);
  const defaultPrice = shishaPriceFor(chosen);
  const price = priceText !== null && priceText !== "" ? Number(priceText) : defaultPrice;
  const key = comboKeyOf(selected);
  const match = chosen.length ? order.items.find((i) => i.kind === "shisha" && i.comboKey === key && i.unitPrice === price) : undefined;
  const sameComboOtherPrice = chosen.length && !match && order.items.some((i) => i.kind === "shisha" && i.comboKey === key);
  const priceValid = Number.isFinite(price) && price > 0;

  const toggle = (id: string) => {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
    setPriceText(null);
  };
  const reset = () => {
    setSelected([]);
    setQty(1);
    setPriceText(null);
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <p className="text-sm font-medium text-ink-2">Choose one or more flavors for this shisha</p>
          <AnimatePresence>
            {selected.length > 0 && (
              <motion.button
                type="button"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={reset}
                className="flex items-center gap-1 text-[13px] font-medium text-ink-3 hover:text-ink"
              >
                <ArrowCounterClockwise weight="bold" className="size-3.5" /> Clear
              </motion.button>
            )}
          </AnimatePresence>
        </div>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {flavors.map((f) => {
            const idx = selected.indexOf(f.id);
            const on = idx >= 0;
            return (
              <li key={f.id}>
                <button
                  type="button"
                  disabled={!f.available}
                  aria-pressed={on}
                  onClick={() => toggle(f.id)}
                  className={cn(
                    "press relative flex h-14 w-full items-center justify-between gap-2 rounded-[14px] border px-3.5 text-left transition-[background-color,border-color,color] duration-200",
                    on
                      ? "border-ink bg-ink text-bg"
                      : f.available
                        ? "border-line bg-surface hover:border-line-strong"
                        : "border-dashed border-line text-ink-3",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{f.name}</span>
                    <span className={cn("tabular block text-[11px]", on ? "text-bg/60" : "text-ink-3")}>
                      {f.available ? `Rs ${formatNumber(f.basePrice)}` : "Unavailable"}
                    </span>
                  </span>
                  <AnimatePresence>
                    {on && (
                      <motion.span
                        initial={{ scale: 0.5, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.5, opacity: 0 }}
                        transition={spring.snappy}
                        className="flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink"
                      >
                        <Check weight="bold" className="size-3" />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <motion.div
        layout
        transition={spring.layout}
        className={cn(
          "rounded-[18px] border p-4 transition-colors duration-200",
          chosen.length
            ? "sticky bottom-[calc(148px+env(safe-area-inset-bottom))] z-10 border-line-strong bg-surface shadow-lg lg:bottom-4"
            : "border-dashed border-line bg-transparent",
        )}
      >
        {chosen.length === 0 ? (
          <p className="flex items-center gap-2.5 py-2 text-sm text-ink-3">
            <Wind className="size-5" />
            Selected flavors build the shisha here. Order of selection does not matter.
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink-3">{chosen.length > 1 ? "Mixed shisha" : "Single-flavor shisha"}</p>
                <p className="mt-0.5 text-[17px] font-semibold tracking-[-0.01em]">{comboName(chosen.map((c) => c.name))}</p>
              </div>
              <span className="tabular shrink-0 pt-4 text-sm text-ink-3">
                {qty > 1 ? `${qty} × ` : ""}Rs {formatNumber(priceValid ? price : 0)}
              </span>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-ink-3">Selling price</span>
                <span className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-ink-3">Rs</span>
                  <input
                    inputMode="numeric"
                    value={priceText ?? String(defaultPrice)}
                    onChange={(e) => setPriceText(e.target.value.replace(/[^\d]/g, ""))}
                    aria-invalid={!priceValid}
                    className="tabular h-10 w-32 rounded-full border border-line-strong bg-surface-2 pl-9 pr-3 text-sm font-semibold outline-none transition-[border-color,box-shadow] focus:border-accent focus:shadow-[0_0_0_4px_var(--accent-soft)] aria-[invalid=true]:border-danger"
                  />
                </span>
              </label>
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-ink-3">Quantity</span>
                <Stepper value={qty} onChange={setQty} />
              </div>
              <Button
                variant="primary"
                size="lg"
                className="ml-auto min-w-[150px]"
                disabled={!priceValid}
                loading={action.isPending}
                icon={<Plus weight="bold" />}
                onClick={() =>
                  action.mutate(
                    { type: "add", input: { kind: "shisha", flavorIds: selected, quantity: qty, unitPrice: price } },
                    { onSuccess: reset },
                  )
                }
              >
                {match ? "Add to existing line" : "Add shisha"}
              </Button>
            </div>
            <p className="text-xs text-ink-3">
              {priceText !== null && price !== defaultPrice && priceValid
                ? `Menu price is Rs ${formatNumber(defaultPrice)}. The adjusted price is recorded in the audit log.`
                : match
                  ? `Same mix at the same price is on the ticket; its quantity goes from ${match.quantity} to ${match.quantity + qty}.`
                  : sameComboOtherPrice
                  ? "This mix is already on the ticket at a different price, so it will be a separate line."
                  : "Default price is the highest selected flavor price, not a sum."}
            </p>
          </div>
        )}
      </motion.div>
    </div>
  );
}
