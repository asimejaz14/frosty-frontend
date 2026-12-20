"use client";

import { ShareNetwork } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { RangePicker, useRangeState } from "@/components/ui/date";
import { Segmented } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { getClock, presetRange, previousRange, RANGE_PRESETS } from "@/lib/business-day";
import { cn } from "@/lib/cn";
import { clockLabel } from "@/lib/format";
import { useClosing, useDashboard, useRangeReport } from "@/lib/queries";
import { ExportCenter } from "./export-center";
import { DayStrip, PeopleSection, ReportsLoading, RevenueSection, SalesSection } from "./report-sections";

/**
 * One reporting dashboard: pick the dates once (one tap for the usual ones)
 * and every figure follows. A single day also shows the day's closing
 * details and revenue by the hour it was paid. Export & share opens every
 * report as a designed PDF or Excel file.
 */
export function ReportsView() {
  const [value, setValue, today] = useRangeState("today");
  const [exportOpen, setExportOpen] = useState(false);
  const range = value?.range;
  const single = !!range && range.from === range.to;

  const report = useRangeReport(range);
  const prev = useRangeReport(range ? previousRange(range) : undefined);
  const closing = useClosing(single ? range!.from : undefined);
  const dashboard = useDashboard(single ? range!.from : "");

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Reports"
        description={`Business days run from ${clockLabel(getClock().startHour)} to the next cutoff. Revenue counts completed, paid orders only.`}
        actions={
          range ? (
            <Button variant="primary" icon={<ShareNetwork weight="bold" />} onClick={() => setExportOpen(true)}>
              Export and share
            </Button>
          ) : null
        }
      />

      {value && today && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="scrollbar-none -mx-4 min-w-0 flex-1 overflow-x-auto px-4 sm:mx-0 sm:flex-none sm:px-0">
            <Segmented
              ariaLabel="Dates"
              value={value.preset === "custom" ? ("custom" as never) : value.preset}
              onChange={(p) => setValue({ preset: p, range: presetRange(p, today) })}
              options={RANGE_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
            />
          </div>
          <RangePicker
            value={value}
            onChange={setValue}
            today={today}
            className={cn(value.preset !== "custom" && "text-ink-2")}
          />
        </div>
      )}

      {!range || report.isPending || !report.data ? (
        <ReportsLoading />
      ) : (
        <div className={cn("flex flex-col gap-5 transition-opacity", report.isPlaceholderData && "opacity-60")}>
          {single && closing.data && <DayStrip closing={closing.data} />}
          <RevenueSection data={report.data} prev={prev.data} range={range} hourly={single ? dashboard.data?.hourly : undefined} />
          <SalesSection data={report.data} range={range} />
          <PeopleSection data={report.data} range={range} />
        </div>
      )}

      {range && <ExportCenter open={exportOpen} onOpenChange={setExportOpen} range={range} />}
    </div>
  );
}
