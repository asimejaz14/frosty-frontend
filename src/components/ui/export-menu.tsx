"use client";

import * as DM from "@radix-ui/react-dropdown-menu";
import { CaretDown, DownloadSimple, FilePdf, FileXls, WhatsappLogo } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/cn";
import { downloadFile, FORMAT_LABEL, getExport, openWhatsApp, shareFile, type ExportFormat } from "@/lib/export";
import { ease } from "@/lib/motion";
import type { ExportParams, ExportReportId } from "@/lib/types";
import { Button } from "./button";

export type ExportMode = "download" | "share";

/**
 * Fetches a designed file from the server, then downloads it or sends it on
 * WhatsApp. `busy` is the key of the action in progress, for spinners.
 */
export function useExporter() {
  const [busy, setBusy] = useState<string | null>(null);

  async function run(
    key: string,
    report: ExportReportId,
    format: ExportFormat,
    params: ExportParams,
    mode: ExportMode,
    message: string,
  ) {
    setBusy(key);
    try {
      const file = await getExport(report, format, params);
      if (mode === "download") {
        downloadFile(file);
        toast.success(`${FORMAT_LABEL[format]} downloaded`, { description: file.fileName });
        return;
      }
      const outcome = await shareFile(file, message);
      if (outcome === "needs-tap") {
        toast("Your file is ready", {
          description: file.fileName,
          duration: 20_000,
          action: { label: "Send on WhatsApp", onClick: () => void shareFile(file, message) },
        });
      } else if (outcome === "downloaded") {
        toast("File downloaded. Attach it in WhatsApp", {
          description: `${file.fileName} is in your Downloads folder.`,
          duration: 20_000,
          action: { label: "Open WhatsApp", onClick: () => openWhatsApp(message) },
        });
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally {
      setBusy(null);
    }
  }

  return { busy, run };
}

const ITEMS: [ExportMode, ExportFormat, string, typeof FilePdf][] = [
  ["download", "pdf", "PDF", FilePdf],
  ["download", "xlsx", "Excel", FileXls],
  ["share", "pdf", "PDF", WhatsappLogo],
  ["share", "xlsx", "Excel", WhatsappLogo],
];

/** "Export" button: download a designed PDF or Excel file, or send it on WhatsApp. */
export function ExportMenu({
  report,
  params,
  message,
  label = "Export",
  size = "md",
  className,
}: {
  report: ExportReportId;
  params: ExportParams;
  /** Text that goes with the file on WhatsApp. */
  message: string;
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
                {(["download", "share"] as const).map((mode, g) => (
                  <DM.Group key={mode} className={cn(g > 0 && "mt-1 border-t border-line pt-1")}>
                    <DM.Label className="px-2.5 pb-1 pt-1.5 text-xs font-medium text-ink-3">
                      {mode === "download" ? "Download" : "Send on WhatsApp"}
                    </DM.Label>
                    {ITEMS.filter(([m]) => m === mode).map(([m, f, title, Icon]) => (
                      <DM.Item
                        key={`${m}-${f}`}
                        onSelect={() => run(`${m}-${f}`, report, f, params, m, message)}
                        className="flex cursor-pointer items-center gap-3 rounded-[11px] px-2.5 py-2 outline-none transition-colors data-[highlighted]:bg-surface-2"
                      >
                        <Icon weight={m === "share" ? "fill" : "regular"} className={cn("size-5", m === "share" ? "text-success" : "text-ink-2")} />
                        <span>
                          <span className="block text-sm font-medium">{title}</span>
                          <span className="block text-xs text-ink-3">
                            {f === "pdf" ? "Designed report, ready to print" : "Workbook with sortable figures"}
                          </span>
                        </span>
                      </DM.Item>
                    ))}
                  </DM.Group>
                ))}
              </motion.div>
            </DM.Content>
          </DM.Portal>
        )}
      </AnimatePresence>
    </DM.Root>
  );
}
