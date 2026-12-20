"use client";

import { CircleNotch, DownloadSimple, FilePdf, FileXls, WhatsappLogo } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { useExporter } from "@/components/ui/export-menu";
import { Segmented } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { FORMAT_LABEL, preferredFormat, rememberFormat, REPORTS, type ExportFormat, type ReportDef } from "@/lib/export";
import { formatBusinessDateShort, formatRange } from "@/lib/format";
import { rowIn } from "@/lib/motion";
import type { DateRange, ExportParams } from "@/lib/types";

/**
 * Every report in one place: pick PDF or Excel once, then one tap to
 * download or send on WhatsApp. The featured report is the daily closing
 * for a single day and the sales summary for a range.
 */
export function ExportCenter({ open, onOpenChange, range }: { open: boolean; onOpenChange: (o: boolean) => void; range: DateRange }) {
  const [format, setFormat] = useState<ExportFormat>(preferredFormat);
  const { busy, run } = useExporter();
  const single = range.from === range.to;
  const featured = REPORTS.find((r) => r.id === (single ? "closing" : "summary"))!;
  const others = REPORTS.filter((r) => r.id !== featured.id);

  const paramsFor = (r: ReportDef): ExportParams => (r.scope === "day" ? { businessDate: range.to } : { range });
  const periodFor = (r: ReportDef) => (r.scope === "day" ? formatBusinessDateShort(range.to) : formatRange(range.from, range.to));
  const go = (r: ReportDef, mode: "download" | "share") =>
    run(`${r.id}-${mode}`, r.id, format, paramsFor(r), mode, `Frosty Terrace: ${r.title}, ${periodFor(r)}`);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title="Export and share"
      description={`Designed files for ${formatRange(range.from, range.to)}, in the Frosty Terrace style.`}
    >
      <div className="flex flex-col gap-4">
        <Segmented
          ariaLabel="File type"
          stretch
          value={format}
          onChange={(f) => {
            setFormat(f);
            rememberFormat(f);
          }}
          options={[
            { value: "pdf", label: "PDF, to read and print", icon: <FilePdf /> },
            { value: "xlsx", label: "Excel, to work with", icon: <FileXls /> },
          ]}
        />

        <div className="rounded-[18px] bg-inverse p-5 text-inverse-ink">
          <p className="text-xs font-medium text-inverse-ink-2">Recommended · {periodFor(featured)}</p>
          <p className="mt-1 text-lg font-semibold tracking-[-0.01em]">{featured.title}</p>
          <p className="mt-0.5 text-[13px] text-inverse-ink-2">{featured.description}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="accent"
              icon={<WhatsappLogo weight="fill" />}
              loading={busy === `${featured.id}-share`}
              disabled={!!busy}
              onClick={() => go(featured, "share")}
            >
              Send on WhatsApp
            </Button>
            <Button
              icon={<DownloadSimple weight="bold" />}
              loading={busy === `${featured.id}-download`}
              disabled={!!busy}
              onClick={() => go(featured, "download")}
            >
              Download {FORMAT_LABEL[format]}
            </Button>
          </div>
        </div>

        <div>
          <p className="mb-1 text-[13px] font-medium text-ink-2">More reports</p>
          <ul className="-mx-2">
            {others.map((r, i) => (
              <motion.li key={r.id} {...rowIn(i)} className="flex items-center gap-3 rounded-[12px] px-2 py-2.5 hover:bg-surface-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {r.title}
                    {r.scope === "day" && !single && <span className="font-normal text-ink-3"> · {formatBusinessDateShort(range.to)}</span>}
                  </p>
                  <p className="truncate text-xs text-ink-3">{r.description}</p>
                </div>
                <IconButton
                  label={`Send ${r.title} on WhatsApp`}
                  onClick={() => go(r, "share")}
                  disabled={!!busy}
                  tone="solid"
                  className="text-success hover:text-success"
                >
                  {busy === `${r.id}-share` ? <CircleNotch className="animate-spin" /> : <WhatsappLogo weight="fill" />}
                </IconButton>
                <IconButton
                  label={`Download ${r.title} as ${FORMAT_LABEL[format]}`}
                  onClick={() => go(r, "download")}
                  disabled={!!busy}
                  tone="solid"
                >
                  {busy === `${r.id}-download` ? <CircleNotch className="animate-spin" /> : <DownloadSimple weight="bold" />}
                </IconButton>
              </motion.li>
            ))}
          </ul>
        </div>
      </div>
    </Dialog>
  );
}
