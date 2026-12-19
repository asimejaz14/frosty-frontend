"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Skeleton } from "@/components/ui/data";
import { RangePicker, useRangeState } from "@/components/ui/date";
import { Segmented } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { getClock } from "@/lib/business-day";
import { clockLabel } from "@/lib/format";
import { ease } from "@/lib/motion";
import { ClosingTab } from "./closing-tab";
import { AdjustmentsTab, CustomersTab, ExportsTab, ItemsTab, OverviewTab, ShishaTab } from "./range-tabs";

type Tab = "overview" | "closing" | "items" | "shisha" | "customers" | "adjustments" | "exports";

const TABS: { value: Tab; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "closing", label: "Daily closing" },
  { value: "items", label: "Items" },
  { value: "shisha", label: "Shisha" },
  { value: "customers", label: "Customers" },
  { value: "adjustments", label: "Price adjustments" },
  { value: "exports", label: "Exports" },
];

export function ReportsView() {
  const [tab, setTab] = useState<Tab>("overview");
  const [range, setRange, today] = useRangeState("this_week");

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Analytics and reports"
        description={`Every figure uses business dates, each running from ${clockLabel(getClock().startHour)} to the next cutoff. Revenue counts completed, paid orders only.`}
        actions={
          tab !== "closing" && range && today ? <RangePicker value={range} onChange={setRange} today={today} /> : null
        }
      />
      <div className="scrollbar-none -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <Segmented ariaLabel="Report" value={tab} onChange={setTab} options={TABS} />
      </div>
      {!range || !today ? (
        <Skeleton className="h-[480px] rounded-[var(--radius-card)]" />
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 8, filter: "blur(2px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }}
            transition={{ duration: 0.26, ease: ease.out }}
          >
            {tab === "overview" && <OverviewTab range={range.range} />}
            {tab === "closing" && <ClosingTab today={today} />}
            {tab === "items" && <ItemsTab range={range.range} />}
            {tab === "shisha" && <ShishaTab range={range.range} />}
            {tab === "customers" && <CustomersTab range={range.range} />}
            {tab === "adjustments" && <AdjustmentsTab range={range.range} />}
            {tab === "exports" && <ExportsTab range={range.range} />}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}
