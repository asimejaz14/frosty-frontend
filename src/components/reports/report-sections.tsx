"use client";

import { ArrowDownRight, ArrowUpRight, CaretDown, Tag, Warning } from "@phosphor-icons/react";
import { motion } from "motion/react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { DailyBars, HourlyBars, SplitRing } from "@/components/charts";
import { AnimatedNumber, Avatar, EmptyState, Money, Panel, PanelHeader, Skeleton, StatusBadge } from "@/components/ui/data";
import { ExportMenu } from "@/components/ui/export-menu";
import { cn } from "@/lib/cn";
import {
  formatBusinessDateShort,
  formatDateTime,
  formatFullDateTime,
  formatNumber,
  formatPKR,
  formatRange,
  orderLabel,
} from "@/lib/format";
import { rowIn } from "@/lib/motion";
import type { ClosingReport, DashboardData, DateRange, PriceAdjustment, RangeReport, RankedEntry } from "@/lib/types";

const PREVIEW = 6;

export function ReportsLoading() {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-5 lg:grid-cols-12">
        <Skeleton className="h-[360px] rounded-[var(--radius-card)] lg:col-span-8" />
        <Skeleton className="h-[360px] rounded-[var(--radius-card)] lg:col-span-4" />
      </div>
      <Skeleton className="h-[120px] rounded-[var(--radius-card)]" />
      <div className="grid gap-5 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-[300px] rounded-[var(--radius-card)]" />
        ))}
      </div>
    </div>
  );
}

function Change({ now, before, invert }: { now: number; before?: number; invert?: boolean }) {
  if (before === undefined) return null;
  if (!before) return <span className="text-xs text-ink-3">No data for the previous period</span>;
  const pct = ((now - before) / before) * 100;
  const up = pct >= 0;
  const good = invert ? !up : up;
  return (
    <span className="flex items-center gap-1.5 text-xs text-ink-3">
      <span className={cn("tabular inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold", good ? "bg-success-soft text-success" : "bg-danger-soft text-danger")}>
        {up ? <ArrowUpRight weight="bold" className="size-3" /> : <ArrowDownRight weight="bold" className="size-3" />}
        {Math.abs(pct).toFixed(1)}%
      </span>
      vs previous period
    </span>
  );
}

const message = (title: string, range: DateRange) => `Frosty Terrace: ${title}, ${formatRange(range.from, range.to)}`;

/* ------------------------------------------------------------------ */
/* One business day: when it opened and closes, and tickets still open */

export function DayStrip({ closing }: { closing: ClosingReport }) {
  const running = closing.runningOrders;
  return (
    <Panel className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3.5 text-[13px] sm:px-6">
        <span className="text-ink-2">
          Business day <span className="tabular font-medium text-ink">{formatFullDateTime(closing.startsAt)}</span> to{" "}
          <span className="tabular font-medium text-ink">{formatFullDateTime(closing.endsAt)}</span>
        </span>
        <span className="text-ink-3">The cutoff never closes tickets automatically.</span>
      </div>
      {running.length > 0 && (
        <div className="flex items-start gap-3 border-t border-line bg-warning-soft px-5 py-3.5 text-sm sm:px-6">
          <Warning weight="bold" className="mt-0.5 size-4 shrink-0 text-warning" />
          <p>
            <span className="font-medium">
              {running.length} order{running.length > 1 ? "s are" : " is"} still running
            </span>
            <span className="text-ink-2"> and not counted in revenue yet: </span>
            {running.map((o, i) => (
              <span key={o.id}>
                {i > 0 && ", "}
                <Link href={`/orders/${o.id}`} className="font-medium underline decoration-ink-3/40 underline-offset-2 hover:decoration-ink">
                  #{o.number} {orderLabel(o)}
                </Link>
              </span>
            ))}
          </p>
        </div>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* Revenue, payments, key figures                                       */

export function RevenueSection({
  data,
  prev,
  range,
  hourly,
}: {
  data: RangeReport;
  prev?: RangeReport;
  range: DateRange;
  /** Single day: revenue by the hour it was paid. */
  hourly?: DashboardData["hourly"];
}) {
  const t = data.totals;
  const p = prev?.totals;
  const metrics = [
    { label: "Orders", value: t.orders, prev: p?.orders },
    { label: "Completed", value: t.completed, prev: p?.completed },
    { label: "Cancelled", value: t.cancelled, prev: p?.cancelled, invert: true },
    { label: "Still running", value: t.running, hint: "Open tickets, not in revenue yet" },
    { label: "Average order", value: t.averageOrderValue, prev: p?.averageOrderValue, money: true },
    { label: "Customer visits", value: data.customers.visitsInPeriod, prev: prev?.customers.visitsInPeriod },
  ];
  return (
    <>
      <div className="grid gap-5 lg:grid-cols-12">
        <Panel className="lg:col-span-8">
          <div className="flex flex-wrap items-end justify-between gap-4 px-5 pt-5 sm:px-6">
            <div>
              <h2 className="text-sm font-medium text-ink-2">Revenue, {formatRange(range.from, range.to)}</h2>
              <p className="mt-2 text-[44px] font-light leading-none tracking-[-0.04em]">
                <span className="mr-1.5 align-top text-lg font-normal text-ink-3">Rs</span>
                <AnimatedNumber value={t.revenue} />
              </p>
            </div>
            <div className="flex flex-col items-end gap-2">
              <Change now={t.revenue} before={p?.revenue} />
              {!hourly && (
                <span className="flex items-center gap-3 text-xs text-ink-3">
                  <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-ink" />Cash</span>
                  <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-accent" />Online</span>
                </span>
              )}
            </div>
          </div>
          <div className="px-5 pb-5 pt-8 sm:px-6">
            {!t.revenue ? (
              <EmptyState title="No revenue yet" body="Completed, paid orders appear here." className="py-12" />
            ) : hourly ? (
              <>
                <HourlyBars data={hourly} />
                <p className="mt-3 text-xs text-ink-3">By the hour each order was paid.</p>
              </>
            ) : (
              <DailyBars data={data.series} />
            )}
          </div>
        </Panel>
        <Panel className="flex flex-col lg:col-span-4">
          <PanelHeader title="Payment methods" subtitle="Collected on completed orders" />
          <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-6">
            <SplitRing
              a={t.cash}
              b={t.online}
              size={164}
              label={
                <>
                  <span className="text-xs text-ink-3">Cash share</span>
                  <span className="tabular text-2xl font-semibold">{t.revenue ? Math.round((t.cash / t.revenue) * 100) : 0}%</span>
                </>
              }
            />
            <dl className="grid w-full grid-cols-2 gap-px overflow-hidden rounded-[14px] border border-line bg-line">
              {(
                [
                  ["Cash", t.cash, "bg-ink"],
                  ["Online", t.online, "bg-accent"],
                ] as const
              ).map(([k, v, c]) => (
                <div key={k} className="bg-surface p-3.5">
                  <dt className="flex items-center gap-1.5 text-xs text-ink-3"><span className={cn("size-2 rounded-full", c)} />{k}</dt>
                  <dd><Money value={v} className="mt-1 block text-[15px] font-semibold" /></dd>
                </div>
              ))}
            </dl>
          </div>
        </Panel>
      </div>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line md:grid-cols-3 xl:grid-cols-6">
        {metrics.map((m) => (
          <div key={m.label} className="flex flex-col gap-2 bg-surface p-5">
            <span className="text-[13px] text-ink-2">{m.label}</span>
            <span className="text-[28px] font-light leading-none tracking-[-0.03em]">
              {m.money ? <span className="mr-1 text-sm text-ink-3">Rs</span> : null}
              <AnimatedNumber value={m.value} />
            </span>
            {m.prev !== undefined ? <Change now={m.value} before={m.prev} invert={m.invert} /> : <span className="text-xs text-ink-3">{m.hint ?? ""}</span>}
          </div>
        ))}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* What sold                                                            */

function ShowAll({ open, total, onToggle, noun }: { open: boolean; total: number; onToggle: () => void; noun: string }) {
  if (total <= PREVIEW) return null;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="press flex w-full items-center justify-center gap-1.5 border-t border-line py-3 text-[13px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
    >
      {open ? "Show top 6" : `Show all ${formatNumber(total)} ${noun}`}
      <CaretDown weight="bold" className={cn("size-3.5 transition-transform duration-200", open && "rotate-180")} />
    </button>
  );
}

function SalesList({ title, subtitle, rows, unit, action }: { title: string; subtitle: ReactNode; rows: RankedEntry[]; unit: string; action?: ReactNode }) {
  const [all, setAll] = useState(false);
  const total = rows.reduce((s, r) => s + r.sales, 0);
  const qty = rows.reduce((s, r) => s + r.quantity, 0);
  const shown = all ? rows : rows.slice(0, PREVIEW);
  return (
    <Panel className="flex flex-col overflow-hidden">
      <PanelHeader title={title} subtitle={subtitle} action={action} className="flex-nowrap items-start pb-3" />
      {rows.length === 0 ? (
        <p className="flex-1 px-6 py-12 text-center text-sm text-ink-3">Nothing sold in this period.</p>
      ) : (
        <>
          <div className="flex items-baseline justify-between gap-3 px-5 pb-3 sm:px-6">
            <span className="tabular text-[22px] font-light tracking-[-0.02em]">{formatPKR(total)}</span>
            <span className="tabular text-[13px] text-ink-3">{formatNumber(qty)} {unit}</span>
          </div>
          <ol className="flex-1">
            {shown.map((r, i) => (
              <motion.li key={r.key} {...rowIn(i)} className="grid grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-x-3 border-t border-line/70 px-5 py-2.5 sm:px-6">
                <span className="tabular text-xs text-ink-3">{i + 1}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{r.label}</span>
                  <span className="mt-1 block h-1 rounded-full bg-surface-3">
                    <span className="block h-full rounded-full bg-ink" style={{ width: `${total ? (r.sales / total) * 100 : 0}%` }} />
                  </span>
                </span>
                <span className="text-right">
                  <span className="tabular block text-sm font-semibold">{formatNumber(r.quantity)}</span>
                  <span className="tabular block text-xs text-ink-3">{formatPKR(r.sales)}</span>
                </span>
              </motion.li>
            ))}
          </ol>
          <ShowAll open={all} total={rows.length} onToggle={() => setAll((v) => !v)} noun="items" />
        </>
      )}
    </Panel>
  );
}

export function SalesSection({ data, range }: { data: RangeReport; range: DateRange }) {
  const shisha = data.items.shisha;
  const shishaQty = shisha.reduce((s, r) => s + r.quantity, 0);
  const mixed = shisha.filter((r) => r.key.includes("+")).reduce((s, r) => s + r.quantity, 0);
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">What sold</h2>
          <p className="text-[13px] text-ink-3">Completed orders, at the prices actually charged.</p>
        </div>
        <ExportMenu size="sm" report="item-sales" params={{ range }} message={message("item sales", range)} />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <SalesList title="Food" subtitle="Top sellers by quantity" rows={data.items.food} unit="sold" />
        <SalesList title="Drinks and beverages" subtitle="Top sellers by quantity" rows={data.items.beverage} unit="sold" />
        <SalesList
          title="Shisha"
          subtitle={shishaQty ? `By flavors ordered. ${Math.round((mixed / shishaQty) * 100)}% mixed` : "By flavors ordered"}
          rows={shisha}
          unit="shishas"
          action={<ExportMenu size="sm" report="shisha" params={{ range }} message={message("shisha sales", range)} />}
        />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Customers and price adjustments                                      */

export function PeopleSection({ data, range }: { data: RangeReport; range: DateRange }) {
  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <CustomersPanel data={data} range={range} />
      <AdjustmentsPanel rows={data.adjustments} range={range} />
    </div>
  );
}

function CustomersPanel({ data, range }: { data: RangeReport; range: DateRange }) {
  const c = data.customers;
  const [all, setAll] = useState(false);
  const shown = all ? c.frequent : c.frequent.slice(0, PREVIEW);
  return (
    <Panel className="flex flex-col overflow-hidden lg:col-span-5">
      <PanelHeader
        title="Customers"
        subtitle="Registered customers and their completed visits"
        action={<ExportMenu size="sm" report="customers" params={{ range }} message={message("customer visits", range)} />}
        className="flex-nowrap items-start pb-4"
      />
      <dl className="mx-5 grid grid-cols-2 gap-px overflow-hidden rounded-[14px] border border-line bg-line sm:mx-6 sm:grid-cols-4">
        {(
          [
            ["Visits", c.visitsInPeriod],
            ["New", c.newInPeriod],
            ["Repeat", c.repeatInPeriod],
            ["Registered", c.totalRegistered],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="bg-surface px-3.5 py-3">
            <dt className="text-xs text-ink-3">{k}</dt>
            <dd className="tabular mt-1 text-xl font-light tracking-[-0.02em]"><AnimatedNumber value={v} /></dd>
          </div>
        ))}
      </dl>
      <p className="px-5 pb-2 pt-5 text-[13px] font-medium text-ink-2 sm:px-6">Most frequent</p>
      {c.frequent.length === 0 ? (
        <p className="flex-1 px-6 pb-8 pt-4 text-center text-sm text-ink-3">No registered customers completed a visit in this period.</p>
      ) : (
        <ol className="flex-1">
          {shown.map((f, i) => (
            <motion.li key={f.id} {...rowIn(i)} className="flex items-center gap-3 border-t border-line/70 px-5 py-2.5 sm:px-6">
              <Avatar name={f.name} size={30} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{f.name}</span>
                <span className="block text-xs text-ink-3">{f.lastVisitAt ? `Last visit ${formatDateTime(f.lastVisitAt)}` : ""}</span>
              </span>
              <span className="text-right text-sm">
                <span className="tabular font-semibold">{f.periodVisits}</span>
                <span className="block text-xs text-ink-3">{f.visits} all time</span>
              </span>
            </motion.li>
          ))}
        </ol>
      )}
      <ShowAll open={all} total={c.frequent.length} onToggle={() => setAll((v) => !v)} noun="customers" />
    </Panel>
  );
}

function AdjustmentsPanel({ rows, range }: { rows: PriceAdjustment[]; range: DateRange }) {
  const [all, setAll] = useState(false);
  const net = rows.reduce((s, a) => s + a.difference, 0);
  const lines = rows.reduce((s, a) => s + a.quantity, 0);
  const shown = all ? rows.slice(0, 150) : rows.slice(0, PREVIEW);
  return (
    <Panel className="flex flex-col overflow-hidden lg:col-span-7">
      <PanelHeader
        title="Price adjustments"
        subtitle="Sold at a price different from the menu. Cancelled orders are left out."
        action={<ExportMenu size="sm" report="adjustments" params={{ range }} message={message("price adjustments", range)} />}
        className="flex-nowrap items-start pb-4"
      />
      {rows.length === 0 ? (
        <EmptyState icon={<Tag />} title="No price adjustments" body="Every item sold at its menu price." className="flex-1" />
      ) : (
        <>
          <div className="flex flex-wrap gap-8 px-5 pb-4 sm:px-6">
            <div>
              <p className="text-xs text-ink-3">Net difference vs menu</p>
              <p className={cn("tabular mt-1 text-[26px] font-light leading-none tracking-[-0.03em]", net < 0 && "text-accent-text")}>
                {net < 0 ? "−" : net > 0 ? "+" : ""}Rs {formatNumber(Math.abs(net))}
              </p>
            </div>
            <div>
              <p className="text-xs text-ink-3">Adjusted items</p>
              <p className="tabular mt-1 text-[26px] font-light leading-none tracking-[-0.03em]">{formatNumber(lines)}</p>
            </div>
          </div>
          <div className="flex-1 overflow-x-auto">
            <table className="w-full min-w-[540px] text-sm">
              <thead>
                <tr className="border-y border-line text-xs text-ink-3">
                  <th className="py-2.5 pl-5 text-left font-medium sm:pl-6">Order</th>
                  <th className="px-3 py-2.5 text-left font-medium">Item</th>
                  <th className="px-3 py-2.5 text-right font-medium">Menu</th>
                  <th className="px-3 py-2.5 text-right font-medium">Sold at</th>
                  <th className="py-2.5 pr-6 text-right font-medium">Difference</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((a, i) => (
                  <motion.tr key={`${a.orderId}-${i}`} {...rowIn(i)} className="border-b border-line/60 last:border-0 hover:bg-surface-2">
                    <td className="py-2.5 pl-5 sm:pl-6">
                      <Link href={`/orders/${a.orderId}`} className="tabular font-semibold hover:underline">#{a.orderNumber}</Link>
                      <span className="ml-2 text-xs text-ink-3">{formatBusinessDateShort(a.businessDate)}</span>
                      {a.status === "running" && <StatusBadge status="running" className="ml-2" />}
                    </td>
                    <td className="px-3 py-2.5">{a.quantity > 1 ? `${a.quantity}× ` : ""}{a.itemName}</td>
                    <td className="tabular px-3 py-2.5 text-right text-ink-3 line-through decoration-ink-3/40">{formatNumber(a.basePrice)}</td>
                    <td className="tabular px-3 py-2.5 text-right font-medium">{formatNumber(a.unitPrice)}</td>
                    <td className={cn("tabular py-2.5 pr-6 text-right font-semibold", a.difference < 0 ? "text-accent-text" : "text-success")}>
                      {a.difference < 0 ? "−" : "+"}{formatNumber(Math.abs(a.difference))}
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
            {all && rows.length > 150 && <p className="border-t border-line px-6 py-3 text-xs text-ink-3">Showing 150 of {rows.length}. Export for the full list.</p>}
          </div>
          <ShowAll open={all} total={rows.length} onToggle={() => setAll((v) => !v)} noun="adjustments" />
        </>
      )}
    </Panel>
  );
}

