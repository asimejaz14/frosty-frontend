"use client";

import { Check, Plus, Table, UserCircle, X } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { forwardRef, useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { Avatar } from "@/components/ui/data";
import { Input, inputClass } from "@/components/ui/form";
import { Popover } from "@/components/ui/overlay";
import { cn } from "@/lib/cn";
import { formatDateTime, tableLabel } from "@/lib/format";
import { useOnChange } from "@/lib/hooks";
import { useCustomers, useOrders, useSettings } from "@/lib/queries";
import { DEFAULT_TABLE_AREAS, isListed, MAX_TABLE_NAME, orderTable } from "@/lib/tables";

/** A customer picked from the list, or a new name to create. */
export type Who = { kind: "existing"; id: string; name: string } | { kind: "new"; name: string };

/**
 * Customer and table for an order, shown on the order page itself. Either one
 * is enough; the order can't be left with neither.
 */
export function OrderDetailsFields({
  customerName,
  table,
  onCustomer,
  onTable,
  orderId,
  busy,
  attention,
  allowEmpty,
}: {
  customerName: string | null;
  table: string | null;
  onCustomer: (w: Who | null) => void;
  onTable: (t: string | null) => void;
  /** The order being edited, so its own table isn't shown as taken. */
  orderId?: string;
  busy?: boolean;
  /** Highlight both fields: the order needs one of them before it can be saved. */
  attention?: boolean;
  /** A new, unsaved order may have neither yet. */
  allowEmpty?: boolean;
}) {
  const [customerOpen, setCustomerOpen] = useState(false);
  const [tableOpen, setTableOpen] = useState(false);
  // At least one of the two must stay.
  const canClearCustomer = allowEmpty || !!table;
  const canClearTable = allowEmpty || !!customerName;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Popover
        open={customerOpen}
        onOpenChange={setCustomerOpen}
        className="w-[min(360px,calc(100vw-24px))] p-3"
        trigger={
          <Chip
            icon={customerName ? <Avatar name={customerName} size={26} /> : <UserCircle className="size-[22px]" />}
            label="Customer"
            value={customerName}
            empty="Add customer name"
            attention={attention}
            disabled={busy}
          />
        }
      >
        <CustomerSearch
          current={customerName}
          canClear={canClearCustomer}
          onPick={(w) => {
            setCustomerOpen(false);
            onCustomer(w);
          }}
        />
      </Popover>

      <Popover
        open={tableOpen}
        onOpenChange={setTableOpen}
        className="w-[min(380px,calc(100vw-24px))] p-3"
        trigger={
          <Chip
            icon={<Table className="size-[22px]" />}
            label="Table"
            value={table ? tableLabel(table) : null}
            empty="Add table"
            attention={attention}
            disabled={busy}
          />
        }
      >
        <TablePicker
          value={table}
          orderId={orderId}
          canClear={canClearTable}
          onPick={(t) => {
            setTableOpen(false);
            onTable(t);
          }}
        />
      </Popover>
    </div>
  );
}

const Chip = forwardRef<
  HTMLButtonElement,
  { icon: ReactNode; label: string; value: string | null; empty: string; attention?: boolean; disabled?: boolean }
>(function Chip({ icon, label, value, empty, attention, disabled, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled}
      {...rest}
      className={cn(
        "press flex h-11 max-w-full items-center gap-2 rounded-full border pl-1.5 pr-4 text-sm transition-[border-color,background-color,box-shadow] duration-200 disabled:opacity-60",
        value
          ? "border-line bg-surface hover:border-line-strong"
          : attention
            ? "border-accent bg-accent-soft text-accent-text shadow-[0_0_0_4px_var(--accent-soft)]"
            : "border-dashed border-line-strong text-ink-2 hover:border-ink/30 hover:text-ink",
      )}
    >
      <span className={cn("flex size-8 shrink-0 items-center justify-center", !value && "text-current")}>{icon}</span>
      {value ? (
        <span className="flex min-w-0 items-baseline gap-1.5">
          <span className="text-ink-3">{label}</span>
          <span className="truncate font-medium">{value}</span>
        </span>
      ) : (
        <span className="flex items-center gap-1 font-medium">
          <Plus weight="bold" className="size-3.5" /> {empty}
        </span>
      )}
    </button>
  );
});

function CustomerSearch({ current, canClear, onPick }: { current: string | null; canClear: boolean; onPick: (w: Who | null) => void }) {
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query.trim());
  const results = useCustomers(deferred);
  const [active, setActive] = useState(0);
  const list = deferred ? (results.data ?? []).slice(0, 5) : [];
  const exact = list.some((c) => c.name.toLowerCase() === deferred.toLowerCase());
  const options: { who: Who; sub: string }[] = [
    ...list.map((c) => ({
      who: { kind: "existing" as const, id: c.id, name: c.name },
      sub: `${c.visits} visits${c.lastVisitAt ? `, last ${formatDateTime(c.lastVisitAt)}` : ", no visits yet"}`,
    })),
    ...(deferred ? [{ who: { kind: "new" as const, name: deferred }, sub: "" }] : []),
  ];
  useOnChange(deferred, () => setActive(0));

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <UserCircle className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-ink-3" />
        <input
          autoFocus
          autoComplete="off"
          role="combobox"
          aria-label="Customer name"
          aria-expanded={options.length > 0}
          aria-controls="customer-options"
          aria-activedescendant={options.length ? `cust-opt-${active}` : undefined}
          placeholder="Type the customer's name"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (!options.length) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => (a + 1) % options.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => (a - 1 + options.length) % options.length);
            } else if (e.key === "Enter") {
              e.preventDefault();
              onPick(options[active]!.who);
            }
          }}
          className={cn(inputClass, "pl-11")}
        />
      </div>
      <AnimatePresence initial={false}>
        {options.length > 0 && (
          <motion.ul
            id="customer-options"
            role="listbox"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            className="overflow-hidden rounded-[14px] bg-surface-2 p-1"
          >
            {options.map((o, i) => (
              <li
                key={o.who.kind === "existing" ? o.who.id : "new"}
                id={`cust-opt-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onPick(o.who);
                }}
                className={cn("flex cursor-pointer items-center gap-3 rounded-[10px] px-2.5 py-2 transition-colors duration-100", i === active && "bg-surface shadow-sm")}
              >
                {o.who.kind === "existing" ? (
                  <>
                    <Avatar name={o.who.name} size={30} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{o.who.name}</p>
                      <p className="text-xs text-ink-3">{o.sub}</p>
                    </div>
                    {i === active && <Check weight="bold" className="size-4 text-ink-3" />}
                  </>
                ) : (
                  <>
                    <span className="flex size-[30px] items-center justify-center rounded-full border border-dashed border-line-strong text-ink-2">
                      <Plus weight="bold" className="size-3.5" />
                    </span>
                    <p className="text-sm">
                      Add {exact ? "another" : "a new"} customer <span className="font-semibold">“{o.who.name}”</span>
                    </p>
                  </>
                )}
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
      {!deferred && <p className="px-1 text-xs text-ink-3">Search past customers, or type a new name.</p>}
      {current && (
        <ClearButton disabled={!canClear} onClick={() => onPick(null)} title={canClear ? undefined : "Add a table first. An order needs a customer or a table."}>
          Remove {current}
        </ClearButton>
      )}
    </div>
  );
}

function TablePicker({ value, orderId, canClear, onPick }: { value: string | null; orderId?: string; canClear: boolean; onPick: (t: string | null) => void }) {
  const running = useOrders({ status: "running" });
  const settings = useSettings();
  const areas = settings.data?.tableAreas ?? DEFAULT_TABLE_AREAS;
  const [other, setOther] = useState(value && !isListed(areas, value) ? value : "");
  const occupied = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of running.data ?? []) if (o.tableNumber && o.id !== orderId) m.set(o.tableNumber, o.number);
    return m;
  }, [running.data, orderId]);

  return (
    <div className="flex flex-col gap-3">
      {areas.filter((a) => a.tables.length).map((area) => (
        <section key={area.id} aria-label={area.name}>
          <h3 className="mb-1.5 flex items-baseline gap-1.5 px-0.5 text-xs font-semibold text-ink-2">
            <span className="truncate">{area.name}</span>
            <span className="font-normal text-ink-3">{area.tables.length}</span>
          </h3>
          <div className="grid grid-cols-6 gap-1.5">
            {area.tables.map((t) => {
              const full = orderTable(area, t);
              const on = value === full;
              const busy = occupied.get(full);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => onPick(full)}
                  title={busy ? `${full} already has order #${busy}. You can still use it.` : full}
                  aria-label={busy ? `${full}, has running order #${busy}` : full}
                  aria-pressed={on}
                  className={cn(
                    "press relative flex h-11 items-center justify-center rounded-xl border text-[15px] font-medium tabular transition-colors duration-150",
                    on
                      ? "border-ink bg-ink text-bg"
                      : busy
                        ? "border-accent/30 bg-accent-soft text-accent-text hover:border-accent/60"
                        : "border-line bg-surface-2 text-ink-2 hover:border-line-strong hover:text-ink",
                  )}
                >
                  <span className="truncate px-1">{t}</span>
                  {busy && !on && <span aria-hidden className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-accent" />}
                </button>
              );
            })}
          </div>
        </section>
      ))}
      <form
        className="flex items-center gap-2 text-[13px] text-ink-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (other.trim()) onPick(other.trim());
        }}
      >
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2 rounded-full bg-accent" /> Has an open order
        </span>
        <span className="ml-auto whitespace-nowrap">Other:</span>
        <span className="w-20">
          <Input maxLength={MAX_TABLE_NAME} placeholder="Table" value={other} onChange={(e) => setOther(e.target.value)} aria-label="Other table" />
        </span>
        <button type="submit" disabled={!other.trim()} className="press h-9 rounded-full bg-ink px-3 text-[13px] font-medium text-bg disabled:opacity-40">
          Set
        </button>
      </form>
      {value && (
        <ClearButton disabled={!canClear} onClick={() => onPick(null)} title={canClear ? undefined : "Add a customer name first. An order needs a customer or a table."}>
          No table (takeaway or counter)
        </ClearButton>
      )}
    </div>
  );
}

function ClearButton({ children, disabled, onClick, title }: { children: ReactNode; disabled: boolean; onClick: () => void; title?: string }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      className="press flex h-9 items-center justify-center gap-1.5 rounded-full border border-line text-[13px] font-medium text-ink-2 hover:border-line-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-45"
    >
      <X weight="bold" className="size-3.5" />
      {children}
    </button>
  );
}

/** Turns a picked customer into the API's fields. */
export function customerInput(w: Who | null) {
  if (!w) return { customerId: null };
  return w.kind === "existing" ? { customerId: w.id } : { newCustomerName: w.name };
}
