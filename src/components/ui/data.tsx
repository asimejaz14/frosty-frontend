"use client";

import { motion } from "motion/react";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import type { OrderStatus, PaymentMethod, PaymentStatus } from "@/lib/types";

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/**
 * Number whose digits roll to the new value like an odometer; instant under
 * reduced motion. `rollIn` also rolls it up from zero when it first appears,
 * for headline figures.
 */
export function AnimatedNumber({
  value,
  format = formatNumber,
  className,
  rollIn,
}: {
  value: number;
  format?: (n: number) => string;
  className?: string;
  rollIn?: boolean;
}) {
  const chars = [...format(value)];
  return (
    <span className={cn("tabular whitespace-nowrap", rollIn && "odo-in", className)}>
      <span className="sr-only">{chars.join("")}</span>
      <span aria-hidden className="select-none">
        {chars.map((c, i) => {
          // Keyed from the right, so the units stay the units when a digit is added.
          const key = chars.length - i;
          if (!/\d/.test(c)) return <span key={key}>{c}</span>;
          return (
            <span key={key} className="odo-digit">
              <span>{c}</span>
              <span className="odo-strip" style={{ "--d": c } as CSSProperties}>
                {DIGITS.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}

/** Currency with a quiet "Rs" so the figure carries the weight. */
export function Money({
  value,
  className,
  animated,
  prefixClassName,
}: {
  value: number;
  className?: string;
  animated?: boolean;
  prefixClassName?: string;
}) {
  return (
    <span className={cn("tabular whitespace-nowrap", className)}>
      <span className={cn("mr-[0.2em] text-[0.72em] font-medium opacity-55", prefixClassName)}>Rs</span>
      {animated ? <AnimatedNumber value={value} rollIn /> : formatNumber(value)}
    </span>
  );
}

const statusStyles: Record<OrderStatus, string> = {
  running: "bg-accent-soft text-accent-text",
  completed: "bg-success-soft text-success",
  cancelled: "bg-surface-3 text-ink-2",
};

export function StatusBadge({ status, className }: { status: OrderStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium capitalize",
        statusStyles[status],
        className,
      )}
    >
      {status === "running" && <span aria-hidden className="live-pulse size-1.5 rounded-full bg-accent" />}
      {status}
    </span>
  );
}

export function PaymentLabel({ status, method }: { status: PaymentStatus; method?: PaymentMethod }) {
  if (status === "unpaid") return <span className="text-[13px] text-ink-3">Unpaid</span>;
  return <span className="text-[13px] font-medium text-ink-2">{method === "cash" ? "Cash" : "Online"}</span>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton", className)} />;
}

export function EmptyState({
  icon,
  title,
  body,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
      className={cn("flex flex-col items-center justify-center px-6 py-14 text-center", className)}
    >
      {icon && (
        <div className="mb-4 flex size-12 items-center justify-center rounded-2xl border border-line bg-surface-2 text-ink-3 [&_svg]:size-6">
          {icon}
        </div>
      )}
      <p className="text-[15px] font-semibold text-ink">{title}</p>
      {body && <p className="mt-1 max-w-[42ch] text-sm text-ink-2">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </motion.div>
  );
}

/** Section surface. Borders do the separating; the shadow is a faint edge light. Real elevation is for overlays. */
export function Panel({
  children,
  className,
  as: As = "section",
}: {
  children: ReactNode;
  className?: string;
  as?: "section" | "div" | "article";
}) {
  return (
    <As className={cn("rounded-[var(--radius-card)] border border-line bg-surface shadow-card", className)}>{children}</As>
  );
}

export function PanelHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-6", className)}>
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold tracking-[-0.005em] text-ink">{title}</h2>
        {subtitle && <p className="mt-0.5 text-[13px] text-ink-3">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Avatar({ name, size = 32, className }: { name: string; size?: number; className?: string }) {
  // Stable hue from the name, kept within the cool-mineral family.
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  const hue = 140 + (h % 80);
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold",
        "bg-[hsl(var(--av-h)_var(--avatar-bg))] text-[hsl(var(--av-h)_var(--avatar-ink))]",
        className,
      )}
      style={{ width: size, height: size, fontSize: size * 0.38, ["--av-h" as string]: hue }}
    >
      {letters}
    </span>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded-md border border-current/20 px-1.5 py-px font-mono text-[11px] leading-4 opacity-70">
      {children}
    </kbd>
  );
}
