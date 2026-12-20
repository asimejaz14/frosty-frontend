"use client";

import { ClockCounterClockwise, LockSimple } from "@phosphor-icons/react";
import { motion } from "motion/react";
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState, Panel, Skeleton } from "@/components/ui/data";
import { RangePicker, useRangeState } from "@/components/ui/date";
import { ExportMenu } from "@/components/ui/export-menu";
import { SearchInput, Segmented } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { businessDateOf } from "@/lib/business-day";
import { cn } from "@/lib/cn";
import { formatBusinessDate, formatRange, formatTime } from "@/lib/format";
import { rowIn } from "@/lib/motion";
import { useAudit } from "@/lib/queries";
import type { AuditEvent, AuditEventType, AuditQuery } from "@/lib/types";
import { Change, describe, EVENT_META, EventIcon } from "./event-row";

type Group = "all" | "orders" | "items" | "payments" | "customers" | "access" | "system";
const GROUPS: Record<Exclude<Group, "all">, AuditEventType[]> = {
  orders: ["order.created", "order.updated", "order.completed", "order.cancelled", "order.discarded"],
  items: ["item.added", "item.quantity_changed", "item.removed", "item.price_changed"],
  payments: ["payment.recorded"],
  customers: ["customer.created", "customer.updated"],
  access: ["auth.signed_in", "auth.signed_out", "auth.password_changed", "staff.created", "staff.updated", "staff.password_reset"],
  system: ["menu.created", "menu.updated", "settings.updated"],
};

export function AuditView() {
  const [range, setRange, today] = useRangeState("today");
  const [group, setGroup] = useState<Group>("all");
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim());
  const query: AuditQuery = { search: q || undefined, types: group === "all" ? undefined : GROUPS[group], range: range?.range };
  const audit = useAudit(query);
  const events = useMemo(() => audit.data?.pages.flatMap((p) => p.items) ?? [], [audit.data]);
  const total = audit.data?.pages[0]?.total ?? 0;

  const grouped = useMemo(() => {
    const out: { date: string; items: AuditEvent[] }[] = [];
    for (const e of events) {
      const d = businessDateOf(e.at);
      const last = out[out.length - 1];
      if (last?.date === d) last.items.push(e);
      else out.push({ date: d, items: [e] });
    }
    return out;
  }, [events]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Audit log"
        description={
          <span className="inline-flex items-center gap-1.5">
            <LockSimple weight="bold" className="size-3.5" />
            Read-only history of order, payment, customer and menu changes, with who made them and when.
          </span>
        }
        actions={
          <>
            {range && today && <RangePicker value={range} onChange={setRange} today={today} />}
            <ExportMenu
              report="audit"
              params={{ range: range?.range, search: query.search, types: query.types }}
              message={`Frosty Terrace: audit log${range ? `, ${formatRange(range.range.from, range.range.to)}` : ""}`}
            />
          </>
        }
      />

      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="scrollbar-none -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <Segmented
            ariaLabel="Event type"
            value={group}
            onChange={setGroup}
            options={[
              { value: "all", label: "All events" },
              { value: "orders", label: "Orders" },
              { value: "items", label: "Items and prices" },
              { value: "payments", label: "Payments" },
              { value: "customers", label: "Customers" },
              { value: "access", label: "Sign-ins and staff" },
              { value: "system", label: "Menu and settings" },
            ]}
          />
        </div>
        <SearchInput value={search} onChange={setSearch} placeholder="Order, item, person or note" className="xl:w-72" />
      </div>

      <Panel className="overflow-hidden">
        {audit.isPending || !range ? (
          <div className="flex flex-col gap-3 p-5">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-11" />)}</div>
        ) : events.length === 0 ? (
          <EmptyState icon={<ClockCounterClockwise />} title="No events match" body="Widen the date range or clear the filters." />
        ) : (
          <div className={cn("transition-opacity", audit.isPlaceholderData && "opacity-60")}>
            <div className="hidden grid-cols-[88px_200px_110px_minmax(0,1fr)_150px] gap-4 border-b border-line px-6 py-3 text-xs font-medium text-ink-3 lg:grid">
              <span>Time</span>
              <span>Event</span>
              <span>Reference</span>
              <span>Change</span>
              <span>By</span>
            </div>
            {grouped.map((g) => (
              <section key={g.date}>
                <h3 className="border-b border-line bg-surface-2 px-4 py-2 text-xs font-semibold text-ink-2 sm:px-6">
                  {formatBusinessDate(g.date)}
                  <span className="ml-2 font-normal text-ink-3">{g.items.length} events</span>
                </h3>
                <ul>
                  {g.items.map((e, i) => {
                    const d = describe(e);
                    return (
                      <motion.li
                        key={e.id}
                        {...rowIn(i)}
                        className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 border-b border-line/60 px-4 py-3 last:border-0 sm:px-6 lg:grid-cols-[88px_200px_110px_minmax(0,1fr)_150px] lg:items-center lg:gap-4"
                      >
                        <span className="tabular hidden text-[13px] text-ink-3 lg:block">{formatTime(e.at)}</span>
                        <span className="row-span-2 flex items-center gap-2.5 lg:row-span-1">
                          <EventIcon type={e.type} />
                          <span className="hidden text-sm font-medium lg:inline">{EVENT_META[e.type].label}</span>
                        </span>
                        <span className="flex items-center gap-2 lg:block">
                          <span className="text-sm font-medium lg:hidden">{EVENT_META[e.type].label}</span>
                          {e.entity === "order" ? (
                            <Link href={`/orders/${e.entityId}`} className="tabular text-sm font-semibold text-ink hover:underline">
                              {e.entityLabel}
                            </Link>
                          ) : (
                            <span className="truncate text-sm text-ink-2">
                              {{ settings: "Settings", menu_item: "Menu", shisha_tier: "Shisha price", customer: "Customer", staff: "Staff", order: "Order" }[e.entity]}
                            </span>
                          )}
                        </span>
                        <span className="min-w-0 text-sm text-ink-2">
                          <span className="block truncate" title={d.main}>{d.main || (e.type === "order.completed" ? "Ticket closed" : "")}</span>
                          {d.change && <Change change={d.change} />}
                        </span>
                        <span className="col-start-2 text-xs text-ink-3 lg:col-start-auto lg:text-[13px] lg:text-ink-2">
                          <span className="tabular lg:hidden">{formatTime(e.at)}, </span>
                          {e.actorName}
                        </span>
                      </motion.li>
                    );
                  })}
                </ul>
              </section>
            ))}
            <div className="flex items-center justify-center gap-3 border-t border-line p-4">
              <span className="text-xs text-ink-3">
                Showing {events.length} of {total}
              </span>
              {audit.hasNextPage && (
                <Button size="sm" loading={audit.isFetchingNextPage} onClick={() => audit.fetchNextPage()}>
                  Load more
                </Button>
              )}
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
