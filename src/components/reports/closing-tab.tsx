"use client";

import { Warning } from "@phosphor-icons/react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { RankBars } from "@/components/charts";
import { AnimatedNumber, Money, Panel, Skeleton } from "@/components/ui/data";
import { DayStepper } from "@/components/ui/date";
import { ExportMenu } from "@/components/ui/export-menu";
import { cn } from "@/lib/cn";
import type { ExportTable } from "@/lib/export";
import { formatBusinessDate, formatFullDateTime, formatNumber, formatPKR, orderLabel } from "@/lib/format";
import { useClosing } from "@/lib/queries";
import type { ClosingReport } from "@/lib/types";

function closingTable(r: ClosingReport): ExportTable<[string, string | number]> {
  const rows: [string, string | number][] = [
    ["Business date", r.businessDate],
    ["Business day starts", formatFullDateTime(r.startsAt)],
    ["Business day ends", formatFullDateTime(r.endsAt)],
    ["Total orders created", r.totals.orders],
    ["Completed orders", r.totals.completed],
    ["Cancelled orders", r.totals.cancelled],
    ["Running orders", r.totals.running],
    ["Revenue, completed and paid (PKR)", r.totals.revenue],
    ["Cash (PKR)", r.totals.cash],
    ["Online (PKR)", r.totals.online],
    ["Average order value (PKR)", Math.round(r.totals.averageOrderValue)],
    ["Food quantity sold", r.quantities.food],
    ["Beverage quantity sold", r.quantities.beverage],
    ["Shisha quantity sold", r.quantities.shisha],
    ...r.flavors.slice(0, 5).map((f, i) => [`Top flavor ${i + 1}`, `${f.label} (${f.quantity})`] as [string, string]),
    ...r.combos.slice(0, 5).map((f, i) => [`Top combination ${i + 1}`, `${f.label} (${f.quantity})`] as [string, string]),
    ["Price-adjusted lines", r.adjustments.length],
    ["Net price adjustment (PKR)", r.adjustments.reduce((s, a) => s + a.difference, 0)],
  ];
  return {
    fileName: `daily-closing_${r.businessDate}`,
    sheet: "Daily closing",
    columns: [
      { header: "Measure", width: 34, value: (x) => x[0] },
      { header: "Value", width: 30, value: (x) => x[1] },
    ],
    rows,
  };
}

/** Daily closing report (PRD 11). Always available; no manual close needed. */
export function ClosingTab({ today }: { today: string }) {
  const [date, setDate] = useState(today);
  const { data: r, isPending, isPlaceholderData } = useClosing(date);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <DayStepper value={date} onChange={setDate} max={today} />
        {r && <ExportMenu build={() => closingTable(r)} />}
      </div>

      {isPending || !r ? (
        <Skeleton className="h-[560px] rounded-[var(--radius-card)]" />
      ) : (
        <Panel className={cn("overflow-hidden transition-opacity", isPlaceholderData && "opacity-60")}>
          <header className="flex flex-col gap-4 border-b border-line bg-surface-2/60 px-5 py-6 sm:flex-row sm:items-end sm:justify-between sm:px-8">
            <div>
              <p className="text-[13px] font-medium text-ink-3">Daily closing report</p>
              <h2 className="mt-1 text-[24px] font-semibold tracking-[-0.02em]">{formatBusinessDate(r.businessDate)}</h2>
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-0.5 text-[13px]">
              <dt className="text-ink-3">Day opened</dt>
              <dd className="tabular font-medium">{formatFullDateTime(r.startsAt)}</dd>
              <dt className="text-ink-3">Day closes</dt>
              <dd className="tabular font-medium">{formatFullDateTime(r.endsAt)}</dd>
            </dl>
          </header>

          {r.runningOrders.length > 0 && (
            <div className="flex items-start gap-3 border-b border-line bg-warning-soft px-5 py-3.5 text-sm sm:px-8">
              <Warning weight="bold" className="mt-0.5 size-4 shrink-0 text-warning" />
              <p>
                <span className="font-medium">{r.runningOrders.length} order{r.runningOrders.length > 1 ? "s are" : " is"} still running</span>
                <span className="text-ink-2"> and not counted in revenue yet. The cutoff never closes tickets automatically: </span>
                {r.runningOrders.map((o, i) => (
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

          <div className="grid gap-px bg-line lg:grid-cols-3">
            <Block title="Revenue" className="lg:col-span-1">
              <p className="text-[40px] font-light leading-none tracking-[-0.04em]">
                <span className="mr-1.5 align-top text-base text-ink-3">Rs</span>
                <AnimatedNumber value={r.totals.revenue} />
              </p>
              <p className="mt-2 text-xs text-ink-3">Completed and paid orders only</p>
              <Rows
                rows={[
                  ["Cash", <Money key="c" value={r.totals.cash} />],
                  ["Online", <Money key="o" value={r.totals.online} />],
                  ["Average order", formatPKR(r.totals.averageOrderValue)],
                ]}
              />
            </Block>
            <Block title="Orders">
              <Rows
                big
                rows={[
                  ["Created", formatNumber(r.totals.orders)],
                  ["Completed", formatNumber(r.totals.completed)],
                  ["Cancelled", formatNumber(r.totals.cancelled)],
                  ["Still running", formatNumber(r.totals.running)],
                ]}
              />
            </Block>
            <Block title="Quantities sold">
              <Rows
                big
                rows={[
                  ["Food", formatNumber(r.quantities.food)],
                  ["Drinks and beverages", formatNumber(r.quantities.beverage)],
                  ["Shishas", formatNumber(r.quantities.shisha)],
                ]}
              />
            </Block>
          </div>

          <div className="grid gap-px border-t border-line bg-line lg:grid-cols-3">
            <Block title="Popular flavors">
              <RankBars data={r.flavors} limit={5} emptyLabel="No shishas completed" />
            </Block>
            <Block title="Popular combinations">
              <RankBars data={r.combos} limit={5} emptyLabel="No mixed shishas completed" />
            </Block>
            <Block title="Price adjustments">
              {r.adjustments.length === 0 ? (
                <p className="py-6 text-center text-sm text-ink-3">All items sold at menu price.</p>
              ) : (
                <>
                  <p className="tabular text-[28px] font-light leading-none tracking-[-0.03em] text-accent-text">
                    {(() => {
                      const net = r.adjustments.reduce((s, a) => s + a.difference, 0);
                      return `${net < 0 ? "−" : "+"}Rs ${formatNumber(Math.abs(net))}`;
                    })()}
                  </p>
                  <p className="mt-1.5 text-xs text-ink-3">{r.adjustments.length} adjusted lines</p>
                  <ul className="mt-4 flex flex-col gap-2 text-sm">
                    {r.adjustments.slice(0, 5).map((a, i) => (
                      <li key={i} className="flex justify-between gap-3">
                        <span className="truncate">
                          <Link href={`/orders/${a.orderId}`} className="tabular text-ink-3 hover:text-ink">#{a.orderNumber}</Link> {a.itemName}
                        </span>
                        <span className="tabular shrink-0 text-ink-2">
                          {formatNumber(a.basePrice)} to {formatNumber(a.unitPrice)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Block>
          </div>
        </Panel>
      )}
    </div>
  );
}

function Block({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("bg-surface px-5 py-6 sm:px-8", className)}>
      <h3 className="mb-4 text-[13px] font-medium text-ink-3">{title}</h3>
      {children}
    </section>
  );
}

function Rows({ rows, big }: { rows: [string, ReactNode][]; big?: boolean }) {
  return (
    <dl className={cn("flex flex-col", big ? "gap-3" : "mt-5 gap-2 border-t border-line pt-4")}>
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-4">
          <dt className="text-sm text-ink-2">{k}</dt>
          <dd className={cn("tabular font-semibold", big ? "text-[22px] font-light tracking-[-0.02em]" : "text-sm")}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
