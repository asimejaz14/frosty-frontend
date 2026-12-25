"use client";

import * as RD from "@radix-ui/react-dialog";
import * as RP from "@radix-ui/react-popover";
import { Question, X } from "@phosphor-icons/react";
import { AnimatePresence, motion, useDragControls, useReducedMotion } from "motion/react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { ease } from "@/lib/motion";
import { IconButton } from "./button";
import { useMediaQuery } from "@/lib/hooks";

export { useMediaQuery };

const overlayMotion = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.2 } },
  exit: { opacity: 0, transition: { duration: 0.16 } },
};

/**
 * Modal dialog. Centered and scale-in on desktop, a bottom sheet on phones.
 * Exit is faster than enter so dismissal always feels immediate.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = "md",
  hideClose,
  bodyClassName,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  hideClose?: boolean;
  bodyClassName?: string;
}) {
  const mobile = useMediaQuery("(max-width: 639px)");
  const reduce = useReducedMotion();
  const drag = useDragControls();
  const w = size === "sm" ? "sm:max-w-[420px]" : size === "lg" ? "sm:max-w-[640px]" : "sm:max-w-[520px]";

  const panel = mobile
    ? {
        initial: { y: reduce ? 0 : "100%", opacity: reduce ? 0 : 1 },
        animate: { y: 0, opacity: 1, transition: { duration: 0.42, ease: ease.drawer } },
        exit: { y: reduce ? 0 : "100%", opacity: reduce ? 0 : 1, transition: { duration: 0.24, ease: ease.out } },
      }
    : {
        initial: { opacity: 0, scale: reduce ? 1 : 0.96, y: reduce ? 0 : 8 },
        animate: { opacity: 1, scale: 1, y: 0, transition: { type: "spring" as const, duration: 0.36, bounce: 0.06 } },
        exit: { opacity: 0, scale: reduce ? 1 : 0.97, transition: { duration: 0.14, ease: ease.out } },
      };

  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <RD.Portal forceMount>
            <RD.Overlay asChild forceMount>
              <motion.div {...overlayMotion} className="fixed inset-0 z-50 bg-scrim backdrop-blur-[2px]" />
            </RD.Overlay>
            <div className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
              <RD.Content asChild forceMount aria-describedby={description ? undefined : undefined}>
                <motion.div
                  {...panel}
                  // On phones the sheet follows a drag from its top and closes on a pull or a flick down.
                  drag={mobile ? "y" : false}
                  dragControls={drag}
                  dragListener={false}
                  dragConstraints={{ top: 0, bottom: 0 }}
                  dragElastic={{ top: 0.04, bottom: 1 }}
                  onDragEnd={(_, info) => {
                    if (info.offset.y > 120 || info.velocity.y > 500) onOpenChange(false);
                  }}
                  className={cn(
                    "pointer-events-auto relative flex max-h-[92dvh] w-full flex-col overflow-hidden bg-surface shadow-lg outline-none",
                    "rounded-t-[24px] border-t border-line sm:rounded-[var(--radius-card)] sm:border",
                    w,
                  )}
                >
                  {mobile && (
                    <div aria-hidden onPointerDown={(e) => drag.start(e)} className="-mb-3 shrink-0 touch-none pb-3 pt-2.5">
                      <div className="mx-auto h-1 w-10 rounded-full bg-line-strong" />
                    </div>
                  )}
                  <div
                    onPointerDown={mobile ? (e) => drag.start(e) : undefined}
                    className={cn("flex items-start justify-between gap-4 px-6 pb-1 pt-5", mobile && "touch-none")}
                  >
                    <div className="min-w-0">
                      <RD.Title className="text-[19px] font-semibold tracking-[-0.01em] text-ink">{title}</RD.Title>
                      {description ? (
                        <RD.Description className="mt-1 text-sm text-ink-2">{description}</RD.Description>
                      ) : (
                        <RD.Description className="sr-only">{typeof title === "string" ? title : "Dialog"}</RD.Description>
                      )}
                    </div>
                    {!hideClose && (
                      <RD.Close asChild>
                        <IconButton label="Close" size="sm" className="-mr-2 -mt-0.5">
                          <X weight="bold" className="transition-transform duration-200 hover:rotate-90" />
                        </IconButton>
                      </RD.Close>
                    )}
                  </div>
                  <div className={cn("scroll-thin min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-4", bodyClassName)}>{children}</div>
                  {footer && (
                    <div className="flex items-center justify-end gap-2 border-t border-line bg-surface-2/60 px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                      {footer}
                    </div>
                  )}
                </motion.div>
              </RD.Content>
            </div>
          </RD.Portal>
        )}
      </AnimatePresence>
    </RD.Root>
  );
}

/** Side sheet for editing records without leaving the list. */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const mobile = useMediaQuery("(max-width: 639px)");
  if (mobile)
    return (
      <Dialog open={open} onOpenChange={onOpenChange} title={title} description={description} footer={footer}>
        {children}
      </Dialog>
    );
  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <RD.Portal forceMount>
            <RD.Overlay asChild forceMount>
              <motion.div {...overlayMotion} className="fixed inset-0 z-50 bg-scrim-soft" />
            </RD.Overlay>
            <RD.Content asChild forceMount>
              <motion.div
                initial={{ x: "104%" }}
                animate={{ x: 0, transition: { duration: 0.42, ease: ease.drawer } }}
                exit={{ x: "104%", transition: { duration: 0.24, ease: ease.out } }}
                className="fixed bottom-3 right-3 top-3 z-50 flex w-[440px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-lg outline-none"
              >
                <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
                  <div>
                    <RD.Title className="text-[19px] font-semibold tracking-[-0.01em]">{title}</RD.Title>
                    <RD.Description className={description ? "mt-1 text-sm text-ink-2" : "sr-only"}>
                      {description ?? "Edit details"}
                    </RD.Description>
                  </div>
                  <RD.Close asChild>
                    <IconButton label="Close" size="sm" className="-mr-2">
                      <X weight="bold" />
                    </IconButton>
                  </RD.Close>
                </div>
                <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-6 py-6">{children}</div>
                {footer && <div className="flex items-center justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
              </motion.div>
            </RD.Content>
          </RD.Portal>
        )}
      </AnimatePresence>
    </RD.Root>
  );
}

/** Origin-aware popover: scales from its trigger, never from center. */
export function Popover({
  open,
  onOpenChange,
  trigger,
  children,
  align = "start",
  className,
  sideOffset = 8,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  trigger: ReactNode;
  children: ReactNode;
  align?: "start" | "center" | "end";
  className?: string;
  sideOffset?: number;
}) {
  return (
    <RP.Root open={open} onOpenChange={onOpenChange}>
      <RP.Trigger asChild>{trigger}</RP.Trigger>
      <AnimatePresence>
        {open && (
          <RP.Portal forceMount>
            <RP.Content asChild forceMount align={align} sideOffset={sideOffset} collisionPadding={12}>
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.18, ease: ease.out } }}
                exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.12, ease: ease.out } }}
                style={{ transformOrigin: "var(--radix-popover-content-transform-origin)" }}
                className={cn(
                  // Never taller than the space on screen; scrolls inside instead.
                  "scroll-thin z-50 max-h-[var(--radix-popover-content-available-height)] overflow-y-auto rounded-[16px] border border-line bg-surface p-2 shadow-lg outline-none",
                  className,
                )}
              >
                {children}
              </motion.div>
            </RP.Content>
          </RP.Portal>
        )}
      </AnimatePresence>
    </RP.Root>
  );
}

/**
 * A small "?" next to a label. Tapping it explains the term in plain words;
 * works on touch screens, where hover tooltips don't.
 */
export function HelpTip({ children, label = "What is this?", className }: { children: ReactNode; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      align="start"
      className="max-w-[280px] p-3.5 text-[13px] leading-relaxed text-ink-2"
      trigger={
        <button
          type="button"
          aria-label={label}
          title={label}
          className={cn(
            "press inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-line-strong text-ink-3 transition-colors hover:border-ink/30 hover:text-ink",
            open && "border-ink/30 text-ink",
            className,
          )}
        >
          <Question weight="bold" className="size-3" />
        </button>
      }
    >
      {children}
    </Popover>
  );
}
