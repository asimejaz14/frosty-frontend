"use client";

import { CaretRight, Printer, Receipt } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { EmptyState, Money, Panel, PaymentLabel, Skeleton, StatusBadge } from "@/components/ui/data";
import { RangePicker, useRangeState } from "@/components/ui/date";
import { ExportMenu } from "@/components/ui/export-menu";
import { SearchInput, Segmented } from "@/components/ui/form";
import { SwipeRow, type SwipeAction } from "@/components/ui/swipe-row";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import { formatBusinessDateShort, formatRange, formatTime, lineLabel, orderName, tableLabel } from "@/lib/format";
import { ease, rowIn } from "@/lib/motion";
import { printItemsAgain } from "@/lib/print";
import { useOrders, usePrintReceipt } from "@/lib/queries";
import type { Order, OrderStatus, PaymentMethod } from "@/lib/types";

type Tab = OrderStatus | "all";
const PAGE = 40;

function itemSummary(o: Order) {
  if (!o.items.length) return "No items";
  return o.items.map((i) => `${i.quantity > 1 ? `${i.quantity}× ` : ""}${lineLabel(i)}`).join(", ");
}

export function OrdersView() {
  const params = useSearchParams();
  const router = useRouter();
  const initial = (params.get("status") as Tab) ?? "running";
  const [tab, setTabState] = useState<Tab>(["running", "completed", "cancelled", "all"].includes(initial) ? initial : "running");
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState<PaymentMethod | "all">("all");
  const [rangeValue, setRange, today] = useRangeState("today");
  const [limit, setLimit] = useState(PAGE);
  const q = useDeferredValue(search.trim());

  const setTab = (t: Tab) => {
    setTabState(t);
    setLimit(PAGE);
    router.replace(`/orders?status=${t}`, { scroll: false });
  };

  // Running tickets are listed regardless of date: the 04:00 cutoff never closes them.
  const running = useOrders({ status: "running", search: q || undefined });
  const ranged = useOrders({ status: "all", search: q || undefined, range: rangeValue?.range });

  const lists = useMemo(() => {
    const all = ranged.data ?? [];
    const byMethod = (o: Order) => method === "all" || o.payments[0]?.method === method;
    return {
      running: running.data ?? [],
      completed: all.filter((o) => o.status === "completed" && byMethod(o)),
      cancelled: all.filter((o) => o.status === "cancelled"),
      all: all.filter(byMethod),
    } satisfies Record<Tab, Order[]>;
  }, [ranged.data, running.data, method]);

  const rows = lists[tab];
  const printReceipt = usePrintReceipt();
  const print = (o: Order) => (o.status === "completed" ? void printReceipt(o) : printItemsAgain(o));
  const canPrint = (o: Order) => o.status !== "cancelled" && o.items.length > 0;
  const printActions = (o: Order): SwipeAction[] =>
    canPrint(o) ? [{ label: "Print", icon: <Printer weight="bold" />, onAction: () => print(o) }] : [];
  const loading = tab === "running" ? running.isPending : ranged.isPending || !rangeValue;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Orders"
        description="Open a ticket to add items, adjust prices, take payment or cancel."
        actions={
          <>
            {rangeValue && today && (
              <span className={cn("transition-opacity", tab === "running" && "pointer-events-none opacity-40")} aria-disabled={tab === "running"}>
                <RangePicker value={rangeValue} onChange={(v) => { setRange(v); setLimit(PAGE); }} today={today} />
              </span>
            )}
            <ExportMenu
              report="orders"
              params={{
                status: tab,
                method: tab === "running" || tab === "cancelled" ? "all" : method,
                search: q || undefined,
                range: tab === "running" ? undefined : rangeValue?.range,
              }}
            />
          </>
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="scrollbar-none -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <Segmented
            ariaLabel="Order status"
            value={tab}
            onChange={setTab}
            options={[
              { value: "running", label: "Running", count: lists.running.length },
              { value: "completed", label: "Completed", count: lists.completed.length },
              { value: "cancelled", label: "Cancelled", count: lists.cancelled.length },
              { value: "all", label: "All", count: lists.all.length },
            ]}
          />
        </div>
        <div className="flex items-center gap-2">
          <AnimatePresence initial={false}>
            {(tab === "completed" || tab === "all") && (
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.18, ease: ease.out }}
              >
                <Segmented
                  ariaLabel="Payment method"
                  size="sm"
                  value={method}
                  onChange={setMethod}
                  options={[
                    { value: "all", label: "Any" },
                    { value: "cash", label: "Cash" },
                    { value: "online", label: "Online" },
                  ]}
                />
              </motion.div>
            )}
          </AnimatePresence>
          <SearchInput value={search} onChange={setSearch} placeholder="Order, customer or table" className="w-full lg:w-72" />
        </div>
      </div>

      <p className="-mt-1 text-xs text-ink-3">
        {tab === "running"
          ? "Showing every open ticket, whatever business date it started on"
          : rangeValue
            ? `Business dates ${formatRange(rangeValue.range.from, rangeValue.range.to)}`
            : " "}
        {rows.some(canPrint) && <span className="hidden max-md:pointer-coarse:inline">. Swipe an order left to print it.</span>}
      </p>

      <Panel className="overflow-hidden">
        {loading ? (
          <div className="flex flex-col gap-3 p-5">
            {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<Receipt />}
            title={q ? "No orders match your search" : tab === "running" ? "No open tickets" : "No orders in this range"}
            body={q ? "Search by order number, customer name or table." : tab === "running" ? "Press N or use New order to start one." : "Try a wider date range."}
          />
        ) : (
          <>
            {/* Desktop table */}
            <table className="hidden w-full text-left md:table">
              <thead>
                <tr className="border-b border-line text-xs font-medium text-ink-3">
                  <th className="py-3 pl-6 pr-3 font-medium">Order</th>
                  <th className="px-3 py-3 font-medium">Customer / table</th>
                  <th className="px-3 py-3 font-medium">Items</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium">Payment</th>
                  <th className="px-3 py-3 text-right font-medium">Total</th>
                  <th className="w-10"><span className="sr-only">Print</span></th>
                  <th className="w-10 pr-4" aria-hidden />
                </tr>
              </thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {rows.slice(0, limit).map((o, i) => (
                    <motion.tr
                      key={o.id}
                      {...rowIn(i)}
                      exit={{ opacity: 0, transition: { duration: 0.12 } }}
                      onClick={() => router.push(`/orders/${o.id}`)}
                      className="group cursor-pointer border-b border-line/70 transition-colors duration-150 last:border-0 hover:bg-surface-2 has-[a:focus-visible]:bg-surface-2"
                    >
                      <td className="py-3.5 pl-6 pr-3">
                        <Link href={`/orders/${o.id}`} className="tabular rounded-md font-semibold" onClick={(e) => e.stopPropagation()}>
                          #{o.number}
                        </Link>
                        <p className="tabular text-xs text-ink-3">
                          {o.businessDate === today ? "Today" : formatBusinessDateShort(o.businessDate)}, {formatTime(o.createdAt)}
                        </p>
                      </td>
                      <td className="px-3 py-3.5">
                        <p className="text-sm font-medium">{orderName(o)}</p>
                        <p className="text-xs text-ink-3">{!o.customerName ? "No customer name" : o.tableNumber ? tableLabel(o.tableNumber) : "No table"}</p>
                      </td>
                      <td className="max-w-[320px] px-3 py-3.5">
                        <p className="truncate text-sm text-ink-2" title={itemSummary(o)}>{itemSummary(o)}</p>
                      </td>
                      <td className="px-3 py-3.5"><StatusBadge status={o.status} /></td>
                      <td className="px-3 py-3.5"><PaymentLabel status={o.paymentStatus} method={o.payments[0]?.method} /></td>
                      <td className={cn("px-3 py-3.5 text-right text-sm font-semibold", o.status === "cancelled" && "text-ink-3 line-through decoration-ink-3/50")}>
                        <Money value={o.total} />
                      </td>
                      <td onClick={(e) => e.stopPropagation()} className="cursor-default">
                        {canPrint(o) && (
                          <IconButton
                            size="sm"
                            label={o.status === "completed" ? `Print the receipt for #${o.number}` : `Print all items for #${o.number}`}
                            onClick={() => print(o)}
                          >
                            <Printer />
                          </IconButton>
                        )}
                      </td>
                      <td className="pr-4 text-ink-3">
                        <CaretRight weight="bold" className="size-4 -translate-x-1 opacity-0 transition-[translate,opacity] duration-200 group-hover:translate-x-0 group-hover:opacity-100" />
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>

            {/* Mobile list */}
            <ul className="divide-y divide-line md:hidden">
              {rows.slice(0, limit).map((o) => (
                <li key={o.id}>
                  <SwipeRow actions={printActions(o)}>
                  <Link href={`/orders/${o.id}`} draggable={false} className="flex items-start gap-3 px-4 py-3.5 active:bg-surface-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="tabular font-semibold">#{o.number}</span>
                        <StatusBadge status={o.status} />
                      </div>
                      <p className="mt-1 truncate text-sm">
                        {orderName(o)}
                        {o.customerName && o.tableNumber && <span className="text-ink-3">, {tableLabel(o.tableNumber)}</span>}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-ink-3">{itemSummary(o)}</p>
                    </div>
                    <div className="text-right">
                      <Money value={o.total} className="text-sm font-semibold" />
                      <p className="tabular mt-1 text-xs text-ink-3">{formatTime(o.createdAt)}</p>
                    </div>
                  </Link>
                  </SwipeRow>
                </li>
              ))}
            </ul>

            {rows.length > limit && (
              <div className="flex items-center justify-center gap-3 border-t border-line p-4">
                <span className="text-xs text-ink-3">
                  Showing {limit} of {rows.length}
                </span>
                <Button size="sm" onClick={() => setLimit((l) => l + PAGE * 2)}>
                  Show more
                </Button>
              </div>
            )}
          </>
        )}
      </Panel>
    </div>
  );
}

export function OrdersSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-10 w-96" />
      <Skeleton className="h-[420px] w-full rounded-[var(--radius-card)]" />
    </div>
  );
}
