"use client";

import * as DM from "@radix-ui/react-dropdown-menu";
import { CaretDown, DownloadSimple, FileCsv, FileXls } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/cn";
import { exportTable, type ExportFormat, type ExportTable } from "@/lib/export";
import { ease } from "@/lib/motion";
import { Button } from "./button";

/** "Export" button that builds the table lazily and downloads CSV or XLSX. */
export function ExportMenu({
  build,
  label = "Export",
  size = "md",
  className,
}: {
  build: () => Promise<ExportTable<any>> | ExportTable<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  label?: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run(format: ExportFormat) {
    setBusy(true);
    try {
      const table = await build();
      if (!table.rows.length) {
        toast.message("Nothing to export", { description: "The current filters return no rows." });
        return;
      }
      await exportTable(table, format);
      toast.success(`Exported ${table.rows.length} rows`, { description: `${table.fileName}.${format}` });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <DM.Root open={open} onOpenChange={setOpen}>
      <DM.Trigger asChild>
        <Button
          variant="secondary"
          size={size}
          loading={busy}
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
                className="z-50 w-52 rounded-[16px] border border-line bg-surface p-1.5 shadow-lg outline-none"
              >
                {(
                  [
                    ["csv", "CSV", "Plain text, any tool", FileCsv],
                    ["xlsx", "Excel", ".xlsx workbook", FileXls],
                  ] as const
                ).map(([f, title, sub, Icon]) => (
                  <DM.Item
                    key={f}
                    onSelect={() => run(f)}
                    className="flex cursor-pointer items-center gap-3 rounded-[11px] px-2.5 py-2 outline-none transition-colors data-[highlighted]:bg-surface-2"
                  >
                    <Icon className="size-5 text-ink-2" />
                    <span>
                      <span className="block text-sm font-medium">{title}</span>
                      <span className="block text-xs text-ink-3">{sub}</span>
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
