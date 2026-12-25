"use client";

import { ArrowCounterClockwise, Check, PencilSimple, Plus, Wind } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useDeferredValue, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Money, Skeleton } from "@/components/ui/data";
import { SearchInput, Segmented, Stepper } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { HelpTip } from "@/components/ui/overlay";
import { comboKeyOf, comboName, MAX_FLAVORS } from "@/lib/mock/rules";
import { ease, rowIn, spring } from "@/lib/motion";
import { groupBySection } from "@/lib/menu-sections";
import { SectionChips } from "@/components/ui/section-chips";
import { useMenu, useShishaTiers } from "@/lib/queries";
import type { AddItemInput, CategoryId, MenuItem, OrderItem, ShishaTierId } from "@/lib/types";

const TABS: { value: CategoryId; label: string }[] = [
  { value: "shisha", label: "Shisha" },
  { value: "food", label: "Food" },
  { value: "beverage", label: "Drinks" },
];

/** Adds an item; `done` runs once it is on the ticket. */
export type AddItem = (input: AddItemInput, done?: () => void) => void;

export function MenuPicker({ items, onAdd, adding }: { items: OrderItem[]; onAdd: AddItem; adding: boolean }) {
  const [tab, setTab] = useState<CategoryId>("shisha");
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim().toLowerCase());
  const menu = useMenu();

  const inTicket = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of items) if (i.menuItemId) m.set(i.menuItemId, (m.get(i.menuItemId) ?? 0) + i.quantity);
    return m;
  }, [items]);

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
                <ItemGrid items={results} onAdd={onAdd} inTicket={inTicket} />
              ) : (
                <p className="py-12 text-center text-sm text-ink-3">No food or drinks match “{search}”.</p>
              )
            ) : tab === "shisha" ? (
              <ShishaBuilder flavors={(menu.data ?? []).filter((m) => m.categoryId === "shisha")} items={items} onAdd={onAdd} adding={adding} />
            ) : (
              <SectionedGrid key={tab} items={(menu.data ?? []).filter((m) => m.categoryId === tab)} onAdd={onAdd} inTicket={inTicket} />
            )}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}

/** Food or drinks, under section headings, with chips to jump to one section. */
function SectionedGrid({ items, onAdd, inTicket }: { items: MenuItem[]; onAdd: AddItem; inTicket: Map<string, number> }) {
  const [section, setSection] = useState<string | null>(null);
  const groups = groupBySection(items);
  if (groups.length < 2) return <ItemGrid items={items} onAdd={onAdd} inTicket={inTicket} />;
  const shown = section ? groups.filter((g) => g.name === section) : groups;
  const offsets = shown.map((_, gi) => shown.slice(0, gi).reduce((n, g) => n + g.items.length, 0));
  return (
    <div className="flex flex-col gap-4">
      <SectionChips sections={groups.map((g) => ({ name: g.name, count: g.items.length }))} total={items.length} value={section} onChange={setSection} />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={section ?? "all"}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          className="flex flex-col gap-5"
        >
          {shown.map((g, gi) => {
            const offset = offsets[gi]!;
            return (
              <section key={g.name} aria-label={g.name} className="flex flex-col gap-2.5">
                {!section && <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-3">{g.name}</h3>}
                <ItemGrid items={g.items} onAdd={onAdd} inTicket={inTicket} offset={offset} />
              </section>
            );
          })}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function ItemGrid({ items, onAdd, inTicket, offset = 0 }: { items: MenuItem[]; onAdd: AddItem; inTicket: Map<string, number>; offset?: number }) {
  const [flash, setFlash] = useState<string | null>(null);
  return (
    <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
      {items.map((m, i) => {
        const count = inTicket.get(m.id) ?? 0;
        return (
          <motion.li key={m.id} {...rowIn(offset + i)}>
            <button
              type="button"
              disabled={!m.available}
              onClick={() => {
                setFlash(m.id);
                onAdd({ kind: "menu", menuItemId: m.id, quantity: 1 });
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
                    className="size-4 text-ink-3 opacity-0 transition-[color,opacity] duration-200 group-hover:opacity-100 group-hover:text-ink"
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
          </motion.li>
        );
      })}
    </ul>
  );
}

/**
 * Configure one shisha: pick the type (sets the price), then 1 to 3 flavors
 * of that type, then quantity. The price belongs to the shisha, not to the
 * flavors.
 */
function ShishaBuilder({ flavors, items, onAdd, adding }: { flavors: MenuItem[]; items: OrderItem[]; onAdd: AddItem; adding: boolean }) {
  const tiers = useShishaTiers();
  const [tierId, setTierId] = useState<ShishaTierId>("normal");
  const [selected, setSelected] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  const [priceText, setPriceText] = useState<string | null>(null);

  const tier = tiers.data?.find((t) => t.id === tierId);
  const tierFlavors = flavors.filter((f) => (f.shishaTier ?? "normal") === tierId);
  const chosen = selected.map((id) => flavors.find((f) => f.id === id)!).filter(Boolean);
  const defaultPrice = tier?.price ?? 0;
  const price = priceText !== null && priceText !== "" ? Number(priceText) : defaultPrice;
  const full = selected.length >= MAX_FLAVORS;
  const key = comboKeyOf(selected);
  const match = chosen.length
    ? items.find((i) => i.kind === "shisha" && i.comboKey === key && i.shishaTier === tierId && i.unitPrice === price)
    : undefined;
  const priceValid = Number.isFinite(price) && price >= 0 && priceText !== "";

  const pickTier = (t: ShishaTierId) => {
    if (t === tierId) return;
    setTierId(t);
    setSelected([]);
    setPriceText(null);
  };
  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= MAX_FLAVORS ? s : [...s, id]));
  const reset = () => {
    setSelected([]);
    setQty(1);
    setPriceText(null);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Step 1: type */}
      <section className="flex flex-col gap-2.5">
        <StepLabel n={1} text="Choose the shisha type">
          <HelpTip label="About shisha types">
            Every shisha is either <b className="text-ink">Normal</b> or <b className="text-ink">Premium</b>. The type sets the price, whatever
            flavors are inside. Prices are changed in <b className="text-ink">Menu → Shisha</b>.
          </HelpTip>
        </StepLabel>
        {tiers.isPending ? (
          <div className="grid grid-cols-2 gap-2.5">
            <Skeleton className="h-[72px] rounded-[16px]" />
            <Skeleton className="h-[72px] rounded-[16px]" />
          </div>
        ) : (
          <div role="radiogroup" aria-label="Shisha type" className="grid grid-cols-2 gap-2.5">
            {(tiers.data ?? []).map((t) => {
              const on = t.id === tierId;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => pickTier(t.id)}
                  className={cn(
                    "press flex min-h-[72px] flex-col items-start justify-center gap-1 rounded-[16px] border px-4 py-3 text-left transition-[background-color,border-color,color] duration-200 sm:flex-row sm:items-center sm:justify-between sm:gap-3",
                    on ? "border-ink bg-ink text-bg" : "border-line bg-surface hover:border-line-strong",
                  )}
                >
                  <span>
                    <span className="block text-[15px] font-semibold">{t.name}</span>
                    <span className={cn("block text-xs", on ? "text-bg/65" : "text-ink-3")}>
                      {flavors.filter((f) => (f.shishaTier ?? "normal") === t.id && f.available).length} flavors
                    </span>
                  </span>
                  <span className="tabular text-[17px] font-semibold">
                    <span className={cn("mr-0.5 text-xs font-medium", on ? "text-bg/60" : "text-ink-3")}>Rs</span>
                    {formatNumber(t.price)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Step 2: flavors */}
      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-3">
          <StepLabel n={2} text={`Pick 1 to ${MAX_FLAVORS} ${tier?.name ?? ""} flavors`} />
          <span className="flex items-center gap-3">
            <span className={cn("tabular text-[13px] font-medium", full ? "text-accent-text" : "text-ink-3")}>
              {selected.length} of {MAX_FLAVORS}
            </span>
            {selected.length > 0 && (
              <button type="button" onClick={reset} className="flex items-center gap-1 text-[13px] font-medium text-ink-3 hover:text-ink">
                <ArrowCounterClockwise weight="bold" className="size-3.5" /> Clear
              </button>
            )}
          </span>
        </div>
        {tierFlavors.length === 0 ? (
          <p className="rounded-[14px] border border-dashed border-line px-4 py-6 text-center text-sm text-ink-3">
            No {tier?.name ?? ""} flavors yet. Add them in Menu → Shisha.
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
            {tierFlavors.map((f) => {
              const on = selected.includes(f.id);
              const blocked = !on && full;
              return (
                <li key={f.id}>
                  <button
                    type="button"
                    disabled={!f.available || blocked}
                    aria-pressed={on}
                    onClick={() => toggle(f.id)}
                    title={!f.available ? "Marked unavailable in Menu" : blocked ? `A shisha can have up to ${MAX_FLAVORS} flavors` : undefined}
                    className={cn(
                      "press relative flex h-14 w-full items-center justify-between gap-2 rounded-[14px] border px-3.5 text-left transition-[background-color,border-color,color,opacity] duration-200",
                      on
                        ? "border-ink bg-ink text-bg"
                        : !f.available
                          ? "border-dashed border-line text-ink-3"
                          : blocked
                            ? "border-line bg-surface opacity-45"
                            : "border-line bg-surface hover:border-line-strong",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{f.name}</span>
                      {!f.available && <span className="block text-[11px]">Unavailable</span>}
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
        )}
        {full && <p className="text-[13px] text-ink-3">That&apos;s the most for one shisha. Tap a chosen flavor to swap it out.</p>}
      </section>

      {/* Step 3: confirm */}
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
            Pick at least one flavor to add this shisha to the ticket.
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-accent-text">{tier?.name} shisha</p>
                <p className="mt-0.5 text-[17px] font-semibold tracking-[-0.01em]">{comboName(chosen.map((c) => c.name))}</p>
              </div>
              <p className="tabular shrink-0 pt-3 text-right text-[17px] font-semibold">
                <span className="mr-0.5 text-xs font-medium text-ink-3">Rs</span>
                {formatNumber((priceValid ? price : 0) * qty)}
                {qty > 1 && <span className="block text-xs font-normal text-ink-3">{qty} × Rs {formatNumber(priceValid ? price : 0)}</span>}
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-ink-3">How many</span>
                <Stepper value={qty} onChange={setQty} />
              </div>
              {priceText === null ? (
                <button
                  type="button"
                  onClick={() => setPriceText(String(defaultPrice))}
                  className="press flex h-10 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13px] font-medium text-ink-2 hover:border-line-strong hover:text-ink"
                >
                  <PencilSimple weight="bold" className="size-3.5" /> Change price
                </button>
              ) : (
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-ink-3">Price for one shisha</span>
                  <span className="relative">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-ink-3">Rs</span>
                    <input
                      inputMode="numeric"
                      autoFocus
                      value={priceText}
                      onChange={(e) => setPriceText(e.target.value.replace(/[^\d]/g, ""))}
                      aria-invalid={!priceValid}
                      className="tabular h-10 w-32 rounded-full border border-line-strong bg-surface-2 pl-9 pr-3 text-sm font-semibold outline-none transition-[border-color,box-shadow] focus:border-accent focus:shadow-[0_0_0_4px_var(--accent-soft)] aria-[invalid=true]:border-danger"
                    />
                  </span>
                </label>
              )}
              <Button
                variant="primary"
                size="lg"
                className="ml-auto min-w-[150px]"
                disabled={!priceValid}
                loading={adding}
                icon={<Plus weight="bold" />}
                onClick={() =>
                  onAdd({ kind: "shisha", flavorIds: selected, quantity: qty, unitPrice: priceText === null ? undefined : price }, reset)
                }
              >
                Add to ticket
              </Button>
            </div>
            <p className="text-xs text-ink-3">
              {priceText !== null && priceValid && price !== defaultPrice
                ? `Usual price is Rs ${formatNumber(defaultPrice)}. Your price is saved in the activity log.`
                : match
                  ? `This shisha is already on the ticket, so its quantity goes from ${match.quantity} to ${match.quantity + qty}.`
                  : `${tier?.name ?? "This"} shisha price: Rs ${formatNumber(defaultPrice)}, whatever the flavors.`}
            </p>
          </div>
        )}
      </motion.div>
    </div>
  );
}

function StepLabel({ n, text, children }: { n: number; text: string; children?: React.ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-sm font-medium text-ink-2">
      <span className="tabular flex size-5 items-center justify-center rounded-full bg-surface-3 text-[11px] font-semibold text-ink">{n}</span>
      {text}
      {children}
    </p>
  );
}
