"use client";

import { AnimatePresence, motion } from "motion/react";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "accent" | "secondary" | "ghost" | "danger" | "danger-soft";
type Size = "sm" | "md" | "lg" | "xl";

const variants: Record<Variant, string> = {
  primary:
    "bg-ink text-bg shadow-sm hover:bg-ink/88 disabled:bg-ink/40",
  accent:
    "bg-accent text-accent-ink shadow-[0_1px_0_0_var(--highlight)_inset,var(--shadow-sm)] hover:bg-accent-hover disabled:opacity-50",
  secondary:
    "bg-surface text-ink border border-line-strong shadow-sm hover:bg-surface-2 hover:border-ink/25 disabled:opacity-50",
  ghost: "text-ink-2 hover:text-ink hover:bg-surface-3/70 disabled:opacity-40",
  danger: "bg-danger text-white shadow-sm hover:brightness-110 disabled:opacity-50",
  "danger-soft": "text-danger hover:bg-danger-soft disabled:opacity-50",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-[13px] gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-12 px-5 text-[15px] gap-2",
  xl: "h-14 px-6 text-base gap-2.5",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
  trailing?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", loading, icon, trailing, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "press group/btn relative inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-full font-medium",
        "transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-[var(--ease-out)]",
        variants[variant],
        sizes[size],
        className,
      )}
      {...rest}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {loading ? (
          <motion.span
            key="spin"
            initial={{ opacity: 0, scale: 0.8, filter: "blur(2px)" }}
            animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ duration: 0.18 }}
            className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent"
          />
        ) : icon ? (
          <motion.span
            key="icon"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ duration: 0.18 }}
            className="flex [&_svg]:size-[1.15em]"
          >
            {icon}
          </motion.span>
        ) : null}
      </AnimatePresence>
      {children}
      {trailing && (
        <span className="flex transition-transform duration-200 ease-[var(--ease-out)] group-hover/btn:translate-x-0.5 [&_svg]:size-[1.1em]">
          {trailing}
        </span>
      )}
    </button>
  );
});

export const IconButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { label: string; size?: "sm" | "md" | "lg" | "xl"; tone?: "default" | "solid" }
>(function IconButton({ label, size = "md", tone = "default", className, children, ...rest }, ref) {
  const s = size === "sm" ? "size-8" : size === "lg" ? "size-11" : size === "xl" ? "size-14" : "size-10";
  return (
    <button
      ref={ref}
      aria-label={label}
      title={label}
      className={cn(
        "press inline-flex shrink-0 items-center justify-center rounded-full transition-colors duration-200 [&_svg]:size-[18px]",
        tone === "solid"
          ? "border border-line-strong bg-surface text-ink shadow-sm hover:bg-surface-2"
          : "text-ink-2 hover:bg-surface-3/70 hover:text-ink",
        "disabled:opacity-40",
        s,
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
});
