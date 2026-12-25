"use client";

import { MagnifyingGlass, Receipt } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useState } from "react";
import { EmptyState, Kbd, Money, StatusBadge } from "@/components/ui/data";
import { SearchInput } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { cn } from "@/lib/cn";
import { formatBusinessDateShort, formatTime, orderLabel } from "@/lib/format";
import { useOrders } from "@/lib/queries";
import { useOnChange } from "@/lib/hooks";

/** Quick order finder (⌘K / Ctrl+K): by number, customer or table. */
export function OrderSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const deferred = useDeferredValue(q.trim());
  const { data, isFetching } = useOrders({ status: "all", search: deferred || undefined });
  const results = deferred
    ? (data ?? []).slice(0, 8)
    : (data ?? []).filter((o) => o.status === "running").slice(0, 8);
  const [active, setActive] = useState(0);

  useOnChange(open, (o) => o && setQ(""));
  useOnChange(deferred, () => setActive(0));

  const go = (id: string) => {
    onOpenChange(false);
    router.push(`/orders/${id}`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Find an order" size="lg">
      <div
        onKeyDown={(e) => {
          if (!results.length) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, results.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            go(results[active]!.id);
          }
        }}
      >
        <SearchInput value={q} onChange={setQ} autoFocus placeholder="Order number, customer or table" />
        <p className="mb-2 mt-5 px-1 text-xs font-medium text-ink-3">
          {deferred ? (isFetching ? "Searching" : `${results.length} match${results.length === 1 ? "" : "es"}`) : "Running now"}
        </p>
        {results.length === 0 && !isFetching ? (
          <EmptyState
            icon={<MagnifyingGlass />}
            title={deferred ? "No orders match" : "No running orders"}
            body={deferred ? "Try an order number like 1042, a name, or a table like Inside 5." : "Start one with the New order button."}
            className="py-8"
          />
        ) : (
          <ul className="flex flex-col gap-0.5" role="listbox" aria-label="Orders">
            {results.map((o, i) => (
              <li key={o.id} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(o.id)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-left transition-colors duration-100",
                    i === active ? "bg-surface-2" : "",
                  )}
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink-3">
                    <Receipt className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="tabular font-semibold">#{o.number}</span>
                      <span className="truncate text-sm text-ink-2">{orderLabel(o)}</span>
                    </span>
                    <span className="block text-xs text-ink-3">
                      {formatBusinessDateShort(o.businessDate)}, {formatTime(o.createdAt)}
                    </span>
                  </span>
                  <StatusBadge status={o.status} className="hidden sm:inline-flex" />
                  <Money value={o.total} className="w-24 text-right text-sm font-semibold" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 hidden items-center gap-3 px-1 text-xs text-ink-3 sm:flex">
          <span className="flex items-center gap-1"><Kbd>↑</Kbd><Kbd>↓</Kbd> to move</span>
          <span className="flex items-center gap-1"><Kbd>Enter</Kbd> to open</span>
        </p>
      </div>
    </Dialog>
  );
}
