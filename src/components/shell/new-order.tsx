"use client";

import { ArrowRight, Check, Plus, UserCircle, X } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Avatar, Kbd } from "@/components/ui/data";
import { Field, Input, inputClass } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { useCreateOrder, useCustomers, useOrders } from "@/lib/queries";
import type { CustomerWithStats } from "@/lib/types";
import { useOnChange } from "@/lib/hooks";

const Ctx = createContext<{ openNewOrder: () => void }>({ openNewOrder: () => {} });
export const useNewOrder = () => useContext(Ctx);

const TABLES = Array.from({ length: 22 }, (_, i) => String(i + 1));

/** Global "New order" entry point; the same flow from every page (PRD 4). */
export function NewOrderProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const openNewOrder = useCallback(() => setOpen(true), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
      if (e.key.toLowerCase() === "n" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <Ctx.Provider value={{ openNewOrder }}>
      {children}
      <NewOrderDialog open={open} onOpenChange={setOpen} />
    </Ctx.Provider>
  );
}

type Who = { kind: "existing"; customer: CustomerWithStats } | { kind: "new"; name: string } | null;

function NewOrderDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const create = useCreateOrder();
  const [who, setWho] = useState<Who>(null);
  const [table, setTable] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const running = useOrders({ status: "running" });

  const occupied = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of running.data ?? []) if (o.tableNumber) m.set(o.tableNumber, o.number);
    return m;
  }, [running.data]);

  useOnChange(open, (o) => {
    if (!o) return;
    setWho(null);
    setTable("");
    setQuery("");
    setError(null);
  });

  const pendingText = query.trim() && !who;

  function submit() {
    if (create.isPending) return;
    if (pendingText) {
      setError(`Select a match for “${query.trim()}” or create a new customer`);
      return;
    }
    if (!who && !table.trim()) {
      setError("Enter a customer name or choose a table");
      return;
    }
    create.mutate(
      {
        customerId: who?.kind === "existing" ? who.customer.id : undefined,
        newCustomerName: who?.kind === "new" ? who.name : undefined,
        tableNumber: table.trim() || undefined,
      },
      {
        onSuccess: (o) => {
          onOpenChange(false);
          router.push(`/orders/${o.id}`);
        },
      },
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New order"
      description="Add a customer, a table, or both."
      footer={
        <>
          <span className="mr-auto hidden items-center gap-1.5 text-xs text-ink-3 sm:flex">
            Open from anywhere with <Kbd>N</Kbd>
          </span>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="accent" loading={create.isPending} onClick={submit} trailing={<ArrowRight weight="bold" />}>
            Start order
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <CustomerPicker
          who={who}
          query={query}
          onQuery={(q) => {
            setQuery(q);
            setError(null);
          }}
          onPick={(w) => {
            setWho(w);
            setQuery("");
            setError(null);
          }}
        />

        <Field label="Table" htmlFor="table-input" hint="Tables with a running order are marked; you can still pick them.">
          <div className="flex flex-col gap-3">
            <Input
              id="table-input"
              inputMode="numeric"
              placeholder="Table number"
              value={table}
              onChange={(e) => {
                setTable(e.target.value);
                setError(null);
              }}
              className="max-w-[180px]"
            />
            <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-11">
              {TABLES.map((t) => {
                const active = table === t;
                const busy = occupied.get(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setTable(active ? "" : t);
                      setError(null);
                    }}
                    title={busy ? `Running order #${busy}` : `Table ${t}`}
                    aria-pressed={active}
                    className={cn(
                      "press relative flex h-10 items-center justify-center rounded-xl border text-sm font-medium tabular transition-colors duration-150",
                      active
                        ? "border-ink bg-ink text-bg"
                        : busy
                          ? "border-accent/30 bg-accent-soft text-accent-text hover:border-accent/60"
                          : "border-line bg-surface-2 text-ink-2 hover:border-line-strong hover:text-ink",
                    )}
                  >
                    {t}
                    {busy && !active && <span aria-hidden className="absolute right-1 top-1 size-1.5 rounded-full bg-accent" />}
                  </button>
                );
              })}
            </div>
          </div>
        </Field>

        <AnimatePresence>
          {error && (
            <motion.p
              role="alert"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="-mt-2 overflow-hidden text-sm font-medium text-danger"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

function CustomerPicker({
  who,
  query,
  onQuery,
  onPick,
}: {
  who: Who;
  query: string;
  onQuery: (q: string) => void;
  onPick: (w: Who) => void;
}) {
  const deferred = useDeferredValue(query.trim());
  const results = useCustomers(deferred);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const list = deferred ? (results.data ?? []).slice(0, 5) : [];
  const exact = list.some((c) => c.name.toLowerCase() === deferred.toLowerCase());
  const options: Who[] = [
    ...list.map((c) => ({ kind: "existing" as const, customer: c })),
    ...(deferred ? [{ kind: "new" as const, name: deferred }] : []),
  ];

  useOnChange(deferred, () => setActive(0));

  if (who)
    return (
      <Field label="Customer">
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex h-14 items-center gap-3 rounded-full border border-line-strong bg-surface-2 pl-2 pr-2"
        >
          <Avatar name={who.kind === "existing" ? who.customer.name : who.name} size={40} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-medium">{who.kind === "existing" ? who.customer.name : who.name}</p>
            <p className="text-xs text-ink-3">
              {who.kind === "existing"
                ? `${who.customer.visits} completed visits${who.customer.lastVisitAt ? `, last ${formatDateTime(who.customer.lastVisitAt)}` : ""}`
                : "New customer record will be created"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onPick(null);
              requestAnimationFrame(() => inputRef.current?.focus());
            }}
            aria-label="Remove customer"
            className="press flex size-9 items-center justify-center rounded-full text-ink-3 hover:bg-surface-3 hover:text-ink"
          >
            <X weight="bold" className="size-4" />
          </button>
        </motion.div>
      </Field>
    );

  return (
    <Field label="Customer" htmlFor="customer-input">
      <div className="relative">
        <UserCircle className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-ink-3" />
        <input
          id="customer-input"
          ref={inputRef}
          autoFocus
          autoComplete="off"
          role="combobox"
          aria-expanded={options.length > 0}
          aria-controls="customer-options"
          aria-activedescendant={options.length ? `cust-opt-${active}` : undefined}
          placeholder="Search or add a customer name"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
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
              onPick(options[active]!);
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
            className="overflow-hidden rounded-[16px] border border-line bg-surface-2 p-1"
          >
            {options.map((o, i) => (
              <li
                key={o!.kind === "existing" ? o!.customer.id : "new"}
                id={`cust-opt-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onPick(o);
                }}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-[12px] px-2.5 py-2 transition-colors duration-100",
                  i === active ? "bg-surface shadow-sm" : "",
                )}
              >
                {o!.kind === "existing" ? (
                  <>
                    <Avatar name={o!.customer.name} size={30} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{o!.customer.name}</p>
                      <p className="text-xs text-ink-3">
                        {o!.customer.visits} visits
                        {o!.customer.lastVisitAt ? `, last ${formatDateTime(o!.customer.lastVisitAt)}` : ", no visits yet"}
                      </p>
                    </div>
                    {i === active && <Check weight="bold" className="size-4 text-ink-3" />}
                  </>
                ) : (
                  <>
                    <span className="flex size-[30px] items-center justify-center rounded-full border border-dashed border-line-strong text-ink-2">
                      <Plus weight="bold" className="size-3.5" />
                    </span>
                    <p className="text-sm">
                      Create {exact ? "another" : "new"} customer <span className="font-semibold">“{o!.name}”</span>
                    </p>
                  </>
                )}
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </Field>
  );
}
