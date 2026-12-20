"use client";

import { ArrowDownRight, ArrowUpRight, FileCsv, FileXls, Tag } from "@phosphor-icons/react";
import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { DailyBars, RankBars, SplitRing } from "@/components/charts";
import { Button } from "@/components/ui/button";
import { AnimatedNumber, Avatar, EmptyState, Money, Panel, PanelHeader, Skeleton, StatusBadge } from "@/components/ui/data";
import { ExportMenu } from "@/components/ui/export-menu";
import { Segmented } from "@/components/ui/form";
import { previousRange } from "@/lib/business-day";
import { rowIn } from "@/lib/motion";
import { cn } from "@/lib/cn";
import { exportTable, REPORTS, type ExportFormat } from "@/lib/export";
import { formatBusinessDateShort, formatDateTime, formatNumber, formatPKR, formatRange } from "@/lib/format";
import { useRangeReport } from "@/lib/queries";
import type { DateRange, RankedEntry } from "@/lib/types";

function Loading() {
  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <Skeleton className="h-[360px] rounded-[var(--radius-card)] lg:col-span-8" />
      <Skeleton className="h-[360px] rounded-[var(--radius-card)] lg:col-span-4" />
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

/* ------------------------------------------------------------------ */

export function OverviewTab({ range }: { range: DateRange }) {
  const { data, isPending, isPlaceholderData } = useRangeReport(range);
  const prev = useRangeReport(previousRange(range));
  if (isPending || !data) return <Loading />;
  const t = data.totals;
  const p = prev.data?.totals;

  const metrics = [
    { label: "Total orders", value: t.orders, prev: p?.orders },
    { label: "Completed", value: t.completed, prev: p?.completed },
    { label: "Cancelled", value: t.cancelled, prev: p?.cancelled, invert: true },
    { label: "Still running", value: t.running },
    { label: "Average order", value: t.averageOrderValue, prev: p?.averageOrderValue, money: true },
    { label: "Customer visits", value: data.customers.visitsInPeriod, prev: prev.data?.customers.visitsInPeriod },
  ];

  return (
    <div className={cn("flex flex-col gap-5 transition-opacity", isPlaceholderData && "opacity-60")}>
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
              <span className="flex items-center gap-3 text-xs text-ink-3">
                <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-ink" />Cash</span>
                <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-accent" />Online</span>
              </span>
            </div>
          </div>
          <div className="px-5 pb-5 pt-8 sm:px-6">
            {t.revenue ? <DailyBars data={data.series} /> : <EmptyState title="No revenue in this range" body="Completed, paid orders appear here." className="py-12" />}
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
              {[
                ["Cash", t.cash, "bg-ink"],
                ["Online", t.online, "bg-accent"],
              ].map(([k, v, c]) => (
                <div key={k as string} className="bg-surface p-3.5">
                  <dt className="flex items-center gap-1.5 text-xs text-ink-3"><span className={cn("size-2 rounded-full", c as string)} />{k}</dt>
                  <dd><Money value={v as number} className="mt-1 block text-[15px] font-semibold" /></dd>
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
            {"prev" in m && m.prev !== undefined ? <Change now={m.value} before={m.prev} invert={m.invert} /> : <span className="text-xs text-ink-3">Open tickets in range</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function SalesTable({ rows, unit = "sold" }: { rows: RankedEntry[]; unit?: string }) {
  const total = rows.reduce((s, r) => s + r.sales, 0);
  const qty = rows.reduce((s, r) => s + r.quantity, 0);
  if (!rows.length) return <p className="px-6 py-10 text-center text-sm text-ink-3">No sales in this range.</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-line text-xs text-ink-3">
          <th className="py-2.5 pl-5 text-left font-medium sm:pl-6">Item</th>
          <th className="px-3 py-2.5 text-right font-medium">Qty</th>
          <th className="px-3 py-2.5 text-right font-medium">Sales</th>
          <th className="hidden w-[28%] py-2.5 pr-6 text-left font-medium sm:table-cell">Share of sales</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <motion.tr key={r.key} {...rowIn(i)} className="border-b border-line/60 last:border-0 hover:bg-surface-2">
            <td className="py-2.5 pl-5 font-medium sm:pl-6">{r.label}</td>
            <td className="tabular px-3 py-2.5 text-right">{formatNumber(r.quantity)}</td>
            <td className="px-3 py-2.5 text-right"><Money value={r.sales} /></td>
            <td className="hidden py-2.5 pr-6 sm:table-cell">
              <div className="flex items-center gap-2">
                <div className="h-1.5 flex-1 rounded-full bg-surface-3">
                  <div className="h-full rounded-full bg-ink" style={{ width: `${total ? (r.sales / total) * 100 : 0}%` }} />
                </div>
                <span className="tabular w-10 text-right text-xs text-ink-3">{total ? ((r.sales / total) * 100).toFixed(0) : 0}%</span>
              </div>
            </td>
          </motion.tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t border-line bg-surface-2/60 font-semibold">
          <td className="py-3 pl-5 sm:pl-6">Total</td>
          <td className="tabular px-3 py-3 text-right">{formatNumber(qty)} <span className="font-normal text-ink-3">{unit}</span></td>
          <td className="px-3 py-3 text-right"><Money value={total} /></td>
          <td className="hidden sm:table-cell" />
        </tr>
      </tfoot>
    </table>
  );
}

export function ItemsTab({ range }: { range: DateRange }) {
  const { data, isPending } = useRangeReport(range);
  const [cat, setCat] = useState<"food" | "beverage">("food");
  if (isPending || !data) return <Loading />;
  return (
    <Panel className="overflow-hidden">
      <PanelHeader
        title="Item sales"
        subtitle="Quantities and actual selling prices from completed orders"
        action={
          <div className="flex items-center gap-2">
            <Segmented ariaLabel="Category" size="sm" value={cat} onChange={setCat} options={[{ value: "food", label: "Food" }, { value: "beverage", label: "Drinks" }]} />
            <ExportMenu size="sm" build={() => REPORTS.find((r) => r.id === "item-sales")!.build(range)} />
          </div>
        }
        className="pb-4"
      />
      <SalesTable rows={data.items[cat]} />
    </Panel>
  );
}

export function ShishaTab({ range }: { range: DateRange }) {
  const { data, isPending } = useRangeReport(range);
  if (isPending || !data) return <Loading />;
  const shishas = data.items.shisha;
  const qty = shishas.reduce((s, r) => s + r.quantity, 0);
  const sales = shishas.reduce((s, r) => s + r.sales, 0);
  const mixed = shishas.filter((r) => r.key.includes("+")).reduce((s, r) => s + r.quantity, 0);
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line lg:grid-cols-4">
        {[
          ["Shishas served", formatNumber(qty)],
          ["Shisha sales", formatPKR(sales)],
          ["Average selling price", formatPKR(qty ? sales / qty : 0)],
          ["Mixed flavors", `${qty ? Math.round((mixed / qty) * 100) : 0}%`],
        ].map(([k, v]) => (
          <div key={k} className="bg-surface p-5 sm:p-6">
            <p className="text-[13px] text-ink-2">{k}</p>
            <p className="tabular mt-2 text-[26px] font-light leading-none tracking-[-0.03em]">{v}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-12">
        <Panel className="lg:col-span-5">
          <PanelHeader title="Flavor popularity" subtitle="Each shisha counts once for every flavor in it" />
          <div className="px-5 pb-6 pt-6 sm:px-6">
            <RankBars data={data.flavors} limit={12} unit="" />
          </div>
        </Panel>
        <Panel className="overflow-hidden lg:col-span-7">
          <PanelHeader
            title="Combinations and singles"
            subtitle="Normalised, so Mint + Paan and Paan + Mint are the same"
            action={<ExportMenu size="sm" build={() => REPORTS.find((r) => r.id === "shisha")!.build(range)} />}
            className="pb-4"
          />
          <SalesTable rows={shishas.slice(0, 20)} unit="shishas" />
        </Panel>
      </div>
    </div>
  );
}

export function CustomersTab({ range }: { range: DateRange }) {
  const { data, isPending } = useRangeReport(range);
  if (isPending || !data) return <Loading />;
  const c = data.customers;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line lg:grid-cols-4">
        {[
          ["Registered customers", c.totalRegistered, "At the end of the range"],
          ["New customers", c.newInPeriod, "Records created in range"],
          ["Repeat customers", c.repeatInPeriod, "Visited in range, 2+ visits in total"],
          ["Completed visits", c.visitsInPeriod, "By registered customers"],
        ].map(([k, v, sub]) => (
          <div key={k as string} className="bg-surface p-5 sm:p-6">
            <p className="text-[13px] text-ink-2">{k}</p>
            <p className="mt-2 text-[32px] font-light leading-none tracking-[-0.04em]"><AnimatedNumber value={v as number} /></p>
            <p className="mt-2 text-xs text-ink-3">{sub}</p>
          </div>
        ))}
      </div>
      <Panel className="overflow-hidden">
        <PanelHeader
          title="Most frequent customers"
          subtitle="Ranked by completed visits in this range"
          action={<ExportMenu size="sm" build={() => REPORTS.find((r) => r.id === "customer-frequency")!.build(range)} />}
          className="pb-4"
        />
        {c.frequent.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-ink-3">No registered customers completed a visit in this range.</p>
        ) : (
          <ol>
            {c.frequent.map((f, i) => (
              <motion.li key={f.id} {...rowIn(i)} className="grid grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-3 border-t border-line/70 px-5 py-3 sm:grid-cols-[24px_minmax(0,1fr)_120px_120px_200px] sm:px-6">
                <span className="tabular text-xs text-ink-3">{i + 1}</span>
                <span className="flex min-w-0 items-center gap-3">
                  <Avatar name={f.name} size={32} />
                  <span className="truncate font-medium">{f.name}</span>
                </span>
                <span className="text-right text-sm"><span className="tabular font-semibold">{f.periodVisits}</span> <span className="text-ink-3">in range</span></span>
                <span className="hidden text-right text-sm text-ink-2 sm:block"><span className="tabular">{f.visits}</span> all time</span>
                <span className="hidden text-right text-sm text-ink-3 sm:block">{f.lastVisitAt ? formatDateTime(f.lastVisitAt) : ""}</span>
              </motion.li>
            ))}
          </ol>
        )}
      </Panel>
    </div>
  );
}

export function AdjustmentsTab({ range }: { range: DateRange }) {
  const { data, isPending } = useRangeReport(range);
  if (isPending || !data) return <Loading />;
  const rows = data.adjustments;
  const net = rows.reduce((s, a) => s + a.difference, 0);
  const lines = rows.reduce((s, a) => s + a.quantity, 0);
  return (
    <Panel className="overflow-hidden">
      <div className="flex flex-wrap items-end justify-between gap-4 px-5 pt-5 sm:px-6">
        <div className="flex flex-wrap gap-8">
          <div>
            <p className="text-[13px] text-ink-2">Net difference vs menu</p>
            <p className={cn("tabular mt-1.5 text-[30px] font-light leading-none tracking-[-0.03em]", net < 0 && "text-accent-text")}>
              {net < 0 ? "−" : net > 0 ? "+" : ""}Rs {formatNumber(Math.abs(net))}
            </p>
          </div>
          <div>
            <p className="text-[13px] text-ink-2">Adjusted items</p>
            <p className="tabular mt-1.5 text-[30px] font-light leading-none tracking-[-0.03em]">{formatNumber(lines)}</p>
          </div>
        </div>
        <ExportMenu size="sm" build={() => REPORTS.find((r) => r.id === "price-adjustments")!.build(range)} />
      </div>
      <p className="px-5 pt-2 text-xs text-ink-3 sm:px-6">Base price is the menu price captured when the item was added; cancelled orders are excluded.</p>
      {rows.length === 0 ? (
        <EmptyState icon={<Tag />} title="No price adjustments" body="Every item in this range sold at its menu price." />
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-y border-line text-xs text-ink-3">
                <th className="py-2.5 pl-5 text-left font-medium sm:pl-6">Order</th>
                <th className="px-3 py-2.5 text-left font-medium">Item</th>
                <th className="px-3 py-2.5 text-right font-medium">Qty</th>
                <th className="px-3 py-2.5 text-right font-medium">Menu price</th>
                <th className="px-3 py-2.5 text-right font-medium">Sold at</th>
                <th className="py-2.5 pr-6 text-right font-medium">Difference</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 150).map((a, i) => (
                <motion.tr key={`${a.orderId}-${i}`} {...rowIn(i)} className="border-b border-line/60 last:border-0 hover:bg-surface-2">
                  <td className="py-2.5 pl-5 sm:pl-6">
                    <Link href={`/orders/${a.orderId}`} className="tabular font-semibold hover:underline">#{a.orderNumber}</Link>
                    <span className="ml-2 text-xs text-ink-3">{formatBusinessDateShort(a.businessDate)}</span>
                    {a.status === "running" && <StatusBadge status="running" className="ml-2" />}
                  </td>
                  <td className="px-3 py-2.5">{a.itemName}</td>
                  <td className="tabular px-3 py-2.5 text-right">{a.quantity}</td>
                  <td className="tabular px-3 py-2.5 text-right text-ink-3 line-through decoration-ink-3/40">{formatNumber(a.basePrice)}</td>
                  <td className="tabular px-3 py-2.5 text-right font-medium">{formatNumber(a.unitPrice)}</td>
                  <td className={cn("tabular py-2.5 pr-6 text-right font-semibold", a.difference < 0 ? "text-accent-text" : "text-success")}>
                    {a.difference < 0 ? "−" : "+"}{formatNumber(Math.abs(a.difference))}
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
          {rows.length > 150 && <p className="border-t border-line px-6 py-3 text-xs text-ink-3">Showing 150 of {rows.length}. Export for the full list.</p>}
        </div>
      )}
    </Panel>
  );
}

export function ExportsTab({ range }: { range: DateRange }) {
  const [busy, setBusy] = useState<string | null>(null);
  async function run(id: string, format: ExportFormat) {
    setBusy(`${id}-${format}`);
    try {
      const table = await REPORTS.find((r) => r.id === id)!.build(range);
      if (!table.rows.length) {
        toast.message("Nothing to export", { description: "No rows for this range." });
        return;
      }
      await exportTable(table, format);
      toast.success(`Exported ${table.rows.length} rows`, { description: `${table.fileName}.${format}` });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally {
      setBusy(null);
    }
  }
  return (
    <Panel className="overflow-hidden">
      <PanelHeader title="Export reports" subtitle={`Business dates ${formatRange(range.from, range.to)}. Files follow the range selected above.`} className="pb-4" />
      <ul>
        {REPORTS.map((r, i) => (
          <motion.li key={r.id} {...rowIn(i)} className="flex flex-col gap-3 border-t border-line/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <p className="font-medium">{r.title}</p>
              <p className="text-[13px] text-ink-3">{r.description}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button size="sm" icon={<FileCsv />} loading={busy === `${r.id}-csv`} onClick={() => run(r.id, "csv")}>CSV</Button>
              <Button size="sm" icon={<FileXls />} loading={busy === `${r.id}-xlsx`} onClick={() => run(r.id, "xlsx")}>Excel</Button>
            </div>
          </motion.li>
        ))}
      </ul>
    </Panel>
  );
}
