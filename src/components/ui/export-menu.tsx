"use client";

import * as DM from "@radix-ui/react-dropdown-menu";
import { CaretDown, DownloadSimple, FilePdf, FileXls } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/cn";
import { downloadFile, FORMAT_LABEL, getExport, type ExportFormat } from "@/lib/export";
import { ease } from "@/lib/motion";
import type { ExportParams, ExportReportId } from "@/lib/types";
import { Button } from "./button";

/**
 * Fetches a designed file from the server and downloads it. `busy` is the
 * key of the download in progress, for spinners.
 */
export function useExporter() {
  const [busy, setBusy] = useState<string | null>(null);

  async function run(key: string, report: ExportReportId, format: ExportFormat, params: ExportParams) {
    setBusy(key);
    try {
      const file = await getExport(report, format, params);
      downloadFile(file);
      toast.success(`${FORMAT_LABEL[format]} downloaded`, { description: file.fileName });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally {
      setBusy(null);
    }
  }

  return { busy, run };
}

const ITEMS: [ExportFormat, string, string, typeof FilePdf][] = [
  ["pdf", "PDF", "Designed report, ready to print", FilePdf],
  ["xlsx", "Excel", "Workbook with sortable figures", FileXls],
];

/** "Export" button: download a designed PDF or Excel file. */
export function ExportMenu({
  report,
  params,
  label = "Export",
  size = "md",
  className,
}: {
  report: ExportReportId;
  params: ExportParams;
  label?: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const { busy, run } = useExporter();

  return (
    <DM.Root open={open} onOpenChange={setOpen}>
      <DM.Trigger asChild>
        <Button
          variant="secondary"
          size={size}
          loading={!!busy}
          icon={<DownloadSimple weight="bold" />}
          trailing={<CaretDown weight="bold" className={cn("transition-transform duration-200", open && "rotate-180")} />}
          className={className}
        >
          {label}
        </Button>
      </DM.Trigger>
      <AnimatePresence>
        {open && (
          <DM.Portal forceMount>
            <DM.Content asChild forceMount align="end" sideOffset={8}>
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.18, ease: ease.out } }}
                exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.12 } }}
                style={{ transformOrigin: "var(--radix-dropdown-menu-content-transform-origin)" }}
                className="z-50 w-60 rounded-[16px] border border-line bg-surface p-1.5 shadow-lg outline-none"
              >
                <DM.Label className="px-2.5 pb-1 pt-1.5 text-xs font-medium text-ink-3">Download</DM.Label>
                {ITEMS.map(([f, title, hint, Icon]) => (
                  <DM.Item
                    key={f}
                    onSelect={() => run(f, report, f, params)}
                    className="flex cursor-pointer items-center gap-3 rounded-[11px] px-2.5 py-2 outline-none transition-colors data-[highlighted]:bg-surface-2"
                  >
                    <Icon className="size-5 text-ink-2" />
                    <span>
                      <span className="block text-sm font-medium">{title}</span>
                      <span className="block text-xs text-ink-3">{hint}</span>
                    </span>
                  </DM.Item>
                ))}
              </motion.div>
            </DM.Content>
          </DM.Portal>
        )}
      </AnimatePresence>
    </DM.Root>
  );
}
