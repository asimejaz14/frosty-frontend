"use client";

import { ArrowDownRight, ArrowRight, ArrowUpRight, Armchair, CoffeeBean, Receipt } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { HourlyBars, RankBars } from "@/components/charts";
import { HelpTip } from "@/components/ui/overlay";
import { AnimatedNumber, EmptyState, Money, Panel, PanelHeader, Skeleton } from "@/components/ui/data";
import { DayStepper, useNow, useToday } from "@/components/ui/date";
import { SearchInput, Segmented } from "@/components/ui/form";
import { businessSlotOf, getClock } from "@/lib/business-day";
import { cn } from "@/lib/cn";
import { clockLabel, formatBusinessDate, formatElapsed, formatPKR, orderName, tableParts, pluralize } from "@/lib/format";
import { ease, fadeUp, listItem, rowIn, staggerParent } from "@/lib/motion";
import { useDashboard, useMe } from "@/lib/queries";
import type { DashboardData, Order, Totals } from "@/lib/types";

function greeting(now: number) {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: getClock().tz, hour: "numeric", hourCycle: "h23" }).format(now));
  if (h >= 4 && h < 12) return "Good morning";
  if (h >= 12 && h < 17) return "Good afternoon";
  return "Good evening";
}

export function DashboardView() {
  const today = useToday();
  const [picked, setDate] = useState<string | null>(null);
  const date = picked ?? today;
  const { data, isPending } = useDashboard(date ?? "");
  const me = useMe();
  const now = useNow(30_000);
  const isToday = date === today;

  return (
    <motion.div variants={staggerParent(0.05)} initial="hidden" animate="show" className="flex flex-col gap-5">
      {/* Greeting and the primary action */}
      <motion.header variants={fadeUp} className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm text-ink-3">
            {date ? (
              <>
                Business day {formatBusinessDate(date)}, from {clockLabel(getClock().startHour)}
              </>
            ) : (
              <span className="inline-block h-4 w-64 skeleton align-middle" />
            )}
          </p>
          <h1 className="mt-1.5 text-[28px] font-semibold leading-tight tracking-[-0.025em] sm:text-[34px]">
            {greeting(now)}
            {me.data ? `, ${me.data.name.split(" ")[0]}` : ""}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {date && today && <DayStepper value={date} onChange={setDate} max={today} />}
        </div>
      </motion.header>

      {/* Headline numbers */}
      <motion.div variants={fadeUp} className="grid gap-5 lg:grid-cols-12">
        <RevenueTile data={data} loading={isPending || !date} isToday={isToday} />
        <CountsStrip totals={data?.totals} previous={data?.previous} loading={isPending || !date} isToday={isToday} />
      </motion.div>

      <motion.div variants={fadeUp} className="grid gap-5 lg:grid-cols-12">
        <RunningBoard orders={data?.runningOrders} loading={isPending} now={now} />
        <Panel className="lg:col-span-7">
          <PanelHeader
            title="Revenue by hour"
            subtitle={`Money collected in each hour, by when it was paid.${isToday ? " The live hour is highlighted." : ""}`}
            action={
              data && (
                <span className="flex items-center gap-3 text-xs text-ink-3">
                  <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-ink" />Peak</span>
                  {isToday && <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-accent" />Now</span>}
                </span>
              )
            }
          />
          <div className="px-5 pb-5 pt-8 sm:px-6">
            {data ? (
              <HourlyBars data={data.hourly} currentSlot={isToday ? businessSlotOf(new Date(now).toISOString()) : undefined} />
            ) : (
              <Skeleton className="h-[210px] w-full" />
            )}
          </div>
        </Panel>
      </motion.div>

      <motion.div variants={fadeUp} className="depth-carousel lg:grid lg:grid-cols-2 lg:gap-5">
        <div className="grid">
        <TopSellers
          title="Shisha"
          subtitle="Most requested flavors, alone or mixed"
          data={data}
          tabs={[{ value: "shisha", label: "Flavors" }]}
        />
        </div>
        <div className="grid">
        <TopSellers
          title="Kitchen and bar"
          subtitle="Best sellers by quantity"
          data={data}
          tabs={[
            { value: "food", label: "Food" },
            { value: "beverage", label: "Drinks" },
          ]}
        />
        </div>
      </motion.div>
    </motion.div>
  );
}

function Delta({ now, before, label, invert }: { now: number; before: number; label: string; invert?: boolean }) {
  if (!before && !now) return <span className="text-xs text-current/60">None {label.replace("vs ", "now or ")}</span>;
  if (!before) return <span className="text-xs opacity-70">None {label.replace("vs ", "by ")}</span>;
  const pct = ((now - before) / before) * 100;
  if (Math.abs(pct) < 0.05)
    return (
      <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
        <span className="rounded-full bg-surface-3 px-1.5 py-0.5 font-semibold text-ink-2">Level</span>
        <span className="opacity-70">{label}</span>
      </span>
    );
  const up = pct >= 0;
  const good = invert ? !up : up;
  return (
    <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
      <span
        className={cn(
          "tabular inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold",
          good ? "bg-success-soft text-success" : "bg-danger-soft text-danger",
        )}
      >
        {up ? <ArrowUpRight weight="bold" className="size-3" /> : <ArrowDownRight weight="bold" className="size-3" />}
        {Math.abs(pct).toFixed(1)}%
      </span>
      <span className="opacity-70">{label}</span>
    </span>
  );
}

function RevenueTile({ data, loading, isToday }: { data?: DashboardData; loading: boolean; isToday: boolean }) {
  const t = data?.totals;
  const cashShare = t && t.revenue ? t.cash / t.revenue : 0;
  return (
    <section className="relative overflow-hidden rounded-[var(--radius-card)] bg-inverse p-6 text-inverse-ink lg:col-span-5">
      {/* A faint ember glow from below, the only lit surface on the page. */}
      <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-16 size-64 rounded-full bg-accent/25 blur-3xl" />
      <div className="relative flex h-full flex-col">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <h2 className="flex items-center gap-1.5 whitespace-nowrap text-sm font-medium text-inverse-ink-2">
            {isToday ? "Collected today" : "Collected"}
            <HelpTip label="What counts as collected?" className="border-inverse-ink-2/40 text-inverse-ink-2 hover:border-inverse-ink-2 hover:text-inverse-ink">
              Money from orders that are paid and completed. Running and cancelled orders don&apos;t count. The day runs from{" "}
              {clockLabel(getClock().startHour)} to {clockLabel(getClock().startHour)} the next morning.
            </HelpTip>
          </h2>
          {t && data && <Delta now={t.revenue} before={data.previous.revenue} label={isToday ? "vs this time yesterday" : "vs previous day"} />}
        </div>
        <div className="mt-6 min-h-[64px]">
          {loading || !t ? (
            <span className="block h-14 w-56 rounded-xl bg-inverse-2" />
          ) : (
            <p className="text-[52px] font-light leading-none tracking-[-0.04em] sm:text-[60px]">
              <span className="mr-2 align-top text-xl font-normal text-inverse-ink-2">Rs</span>
              <AnimatedNumber value={t.revenue} rollIn />
            </p>
          )}
        </div>
        <p className="mt-3 text-sm text-inverse-ink-2">
          {t ? `From ${pluralize(t.completed, "completed order")}, average ${formatPKR(t.averageOrderValue)}` : " "}
        </p>
        <div className="mt-auto pt-8">
          <div className="flex h-2.5 overflow-hidden rounded-full bg-inverse-2">
            <motion.div
              className="h-full bg-inverse-ink"
              initial={{ width: 0 }}
              animate={{ width: `${cashShare * 100}%` }}
              transition={{ duration: 0.8, ease: ease.out }}
            />
            <motion.div
              className="h-full bg-accent"
              initial={{ width: 0 }}
              animate={{ width: t?.revenue ? `${(1 - cashShare) * 100}%` : 0 }}
              transition={{ duration: 0.8, delay: 0.1, ease: ease.out }}
            />
          </div>
          <div className="mt-3 grid grid-cols-2 text-sm">
            <div>
              <p className="flex items-center gap-1.5 text-xs text-inverse-ink-2"><span className="size-2 rounded-full bg-inverse-ink" />Cash</p>
              <Money value={t?.cash ?? 0} animated className="mt-0.5 block text-base font-semibold" />
            </div>
            <div className="text-right">
              <p className="flex items-center justify-end gap-1.5 text-xs text-inverse-ink-2"><span className="size-2 rounded-full bg-accent" />Online</p>
              <Money value={t?.online ?? 0} animated className="mt-0.5 block text-base font-semibold" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function CountsStrip({ totals, previous, loading, isToday }: { totals?: Totals; previous?: Totals; loading: boolean; isToday: boolean }) {
  const cells = [
    { key: "orders", label: "Total orders", href: "/orders?status=all", value: totals?.orders, prev: previous?.orders },
    { key: "running", label: "Running", href: "/orders?status=running", value: totals?.running, live: true },
    { key: "completed", label: "Completed", href: "/orders?status=completed", value: totals?.completed, prev: previous?.completed },
    { key: "cancelled", label: "Cancelled", href: "/orders?status=cancelled", value: totals?.cancelled, prev: previous?.cancelled, invert: true },
  ] as const;
  return (
    <Panel className="grid grid-cols-2 lg:col-span-7">
      {cells.map((c, i) => (
        <Link
          key={c.key}
          href={c.href}
          className={cn(
            "group relative flex min-h-[150px] flex-col justify-between p-5 transition-colors duration-200 hover:bg-surface-2 sm:p-6",
            i % 2 === 0 && "border-r border-line",
            i < 2 && "border-b border-line",
            i === 0 && "rounded-tl-[var(--radius-card)]",
            i === 1 && "rounded-tr-[var(--radius-card)]",
            i === 2 && "rounded-bl-[var(--radius-card)]",
            i === 3 && "rounded-br-[var(--radius-card)]",
          )}
        >
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-medium text-ink-2">
              {"live" in c && c.live && (c.value ?? 0) > 0 && <span className="live-pulse size-2 rounded-full bg-accent" />}
              {c.label}
            </span>
            <ArrowRight
              weight="bold"
              className="size-4 -translate-x-1 text-ink-3 opacity-0 transition-[translate,opacity] duration-200 group-hover:translate-x-0 group-hover:opacity-100"
            />
          </div>
          {loading || c.value === undefined ? (
            <Skeleton className="h-11 w-20" />
          ) : (
            <p className={cn("text-[44px] font-light leading-none tracking-[-0.04em]", "live" in c && c.value > 0 && "text-accent-text")}>
              <AnimatedNumber value={c.value} rollIn />
            </p>
          )}
          <div className="min-h-5 text-ink-2">
            {"prev" in c && c.prev !== undefined && c.value !== undefined ? (
              <Delta now={c.value} before={c.prev} label={isToday ? "vs this time yesterday" : "vs previous day"} invert={"invert" in c} />
            ) : "live" in c ? (
              <span className="text-xs text-ink-3">Open across all business days</span>
            ) : null}
          </div>
        </Link>
      ))}
    </Panel>
  );
}

function RunningBoard({ orders, loading, now }: { orders?: Order[]; loading: boolean; now: number }) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/^#/, "");
    if (!s) return orders ?? [];
    return (orders ?? []).filter((o) =>
      `${o.number} ${o.customerName ?? ""} ${o.tableNumber ? `table ${o.tableNumber} table ${tableParts(o.tableNumber)[1]}` : ""}`.toLowerCase().includes(s),
    );
  }, [orders, q]);

  return (
    <Panel className="flex flex-col lg:col-span-5">
      <PanelHeader
        title={
          <span className="flex items-center gap-2">
            Running now
            {orders && (
              <span className="tabular rounded-full bg-accent-soft px-2 text-xs leading-5 text-accent-text">{orders.length}</span>
            )}
          </span>
        }
        subtitle="Orders still waiting for payment, oldest first"
        action={
          <Link href="/orders?status=running" className="group -my-1.5 flex min-h-8 items-center gap-1 rounded-full px-1 text-sm font-medium text-ink-2 hover:text-ink">
            All orders
            <ArrowRight weight="bold" className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        }
      />
      <div className="px-5 pt-4 sm:px-6">
        <SearchInput value={q} onChange={setQ} placeholder="Find by order, name or table" />
      </div>
      <div className="scroll-thin mt-3 max-h-[300px] min-h-[160px] flex-1 overflow-y-auto px-3 pb-3 sm:px-4">
        {loading ? (
          <div className="flex flex-col gap-2 p-2">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 w-full" />)}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={q ? <Receipt /> : <CoffeeBean />}
            title={q ? "No running order matches" : "All tickets are closed"}
            body={q ? "Search covers running orders only. Use Find order for history." : "New orders will appear here as soon as they start."}
            className="py-8"
          />
        ) : (
          <ul className="flex flex-col">
            <AnimatePresence initial={false}>
              {filtered.map((o, i) => {
                const mins = (now - new Date(o.createdAt).getTime()) / 60000;
                const qty = o.items.reduce((s, i) => s + i.quantity, 0);
                return (
                  <motion.li key={o.id} layout {...listItem} {...rowIn(i)}>
                    <Link
                      href={`/orders/${o.id}`}
                      className="group flex items-center gap-3 rounded-[14px] px-2 py-2.5 transition-colors duration-150 hover:bg-surface-2"
                    >
                      <span
                        className={cn(
                          "flex h-11 w-[62px] shrink-0 flex-col px-1 items-center justify-center rounded-[12px] border leading-none",
                          o.tableNumber ? "border-line-strong bg-surface-2" : "border-dashed border-line-strong",
                        )}
                      >
                        {o.tableNumber ? (
                          <>
                            <span className="max-w-full truncate text-[10px] font-medium text-ink-3">{tableParts(o.tableNumber)[0]}</span>
                            <span className="tabular mt-0.5 text-[15px] font-semibold">{tableParts(o.tableNumber)[1]}</span>
                          </>
                        ) : (
                          <Armchair className="size-4 text-ink-3" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold">{orderName(o)}</span>
                          <span className="tabular text-xs text-ink-3">#{o.number}</span>
                        </span>
                        <span className="mt-0.5 block text-xs text-ink-3">
                          {qty ? pluralize(qty, "item") : "No items yet"}
                          <span className={cn("ml-2 tabular", mins > 120 ? "font-medium text-warning" : "")}>
                            {formatElapsed(o.createdAt, now)}
                          </span>
                        </span>
                      </span>
                      <Money value={o.total} className="text-sm font-semibold" />
                    </Link>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </Panel>
  );
}

function TopSellers<T extends "shisha" | "food" | "beverage">({
  title,
  subtitle,
  data,
  tabs,
}: {
  title: string;
  subtitle: string;
  data?: DashboardData;
  tabs: { value: T; label: string }[];
}) {
  const [tab, setTab] = useState<T>(tabs[0]!.value);
  return (
    <Panel>
      <PanelHeader
        title={title}
        subtitle={subtitle}
        action={tabs.length > 1 ? <Segmented ariaLabel={`${title} ranking`} size="sm" options={tabs} value={tab} onChange={setTab} /> : undefined}
      />
      <div className="px-5 pb-6 pt-6 sm:px-6">
        {data ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={tab}
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.18, ease: ease.out }}
            >
              <RankBars
                data={tab === "shisha" ? data.popular.shisha : data.popular[tab as "food" | "beverage"]}
                limit={6}
                emptyLabel={tab === "shisha" ? "No shisha sold yet on this day" : "Nothing sold yet on this day"}
              />
            </motion.div>
          </AnimatePresence>
        ) : (
          <div className="flex flex-col gap-4">
            {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-7 w-full" />)}
          </div>
        )}
      </div>
    </Panel>
  );
}
