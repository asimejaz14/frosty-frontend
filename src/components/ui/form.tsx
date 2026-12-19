"use client";

import { MagnifyingGlass, Minus, Plus, X } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { spring } from "@/lib/motion";

export const inputClass =
  "h-11 w-full rounded-full border border-line-strong bg-surface px-4 text-[15px] text-ink shadow-[inset_0_1px_2px_hsl(var(--shadow-color)/0.05)] outline-none transition-[border-color,box-shadow] duration-200 hover:border-ink/25 focus:border-accent focus:shadow-[0_0_0_4px_var(--accent-soft)] disabled:opacity-50 aria-[invalid=true]:border-danger aria-[invalid=true]:focus:shadow-[0_0_0_4px_var(--danger-soft)]";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...rest },
  ref,
) {
  return <input ref={ref} className={cn(inputClass, className)} {...rest} />;
});

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
  className,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink-2">
        {label}
      </label>
      {children}
      <AnimatePresence initial={false} mode="wait">
        {error ? (
          <motion.p
            key="err"
            role="alert"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="pl-4 text-[13px] text-danger"
          >
            {error}
          </motion.p>
        ) : hint ? (
          <motion.p key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pl-4 text-[13px] text-ink-3">
            {hint}
          </motion.p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search",
  className,
  autoFocus,
  shortcut,
  inputRef,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  shortcut?: string;
  inputRef?: React.Ref<HTMLInputElement>;
}) {
  return (
    <div className={cn("group relative", className)}>
      <MagnifyingGlass
        className="pointer-events-none absolute left-3.5 top-1/2 size-[17px] -translate-y-1/2 text-ink-3 transition-colors group-focus-within:text-ink"
        weight="bold"
      />
      <input
        ref={inputRef}
        type="search"
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className={cn(inputClass, "h-10 pl-10 pr-10 text-sm [&::-webkit-search-cancel-button]:hidden")}
      />
      <AnimatePresence initial={false}>
        {value ? (
          <motion.button
            key="clear"
            type="button"
            aria-label="Clear search"
            onClick={() => onChange("")}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ duration: 0.15 }}
            className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-ink-3 hover:bg-surface-3 hover:text-ink"
          >
            <X weight="bold" className="size-3.5" />
          </motion.button>
        ) : shortcut ? (
          <motion.kbd
            key="kbd"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-line-strong bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink-3 sm:block"
          >
            {shortcut}
          </motion.kbd>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "press relative inline-flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200",
        checked ? "bg-success" : "bg-line-strong",
        "disabled:opacity-50",
      )}
    >
      <motion.span
        layout
        transition={spring.snappy}
        className={cn("block size-5 rounded-full bg-white shadow-sm", checked ? "ml-auto" : "ml-0")}
      />
    </button>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  count?: number;
  icon?: ReactNode;
}

/** Segmented control / tab list with a shared-layout sliding indicator. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = "md",
  className,
  ariaLabel,
  stretch,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  size?: "sm" | "md";
  className?: string;
  ariaLabel: string;
  stretch?: boolean;
}) {
  const id = useId();
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "relative inline-flex items-center gap-0.5 rounded-full border border-line bg-surface-2 p-1",
        stretch && "flex w-full",
        className,
      )}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-medium transition-colors duration-200",
              size === "sm" ? "h-7 px-3 text-[13px]" : "h-8 px-3.5 text-sm",
              stretch && "flex-1",
              active ? "text-ink" : "text-ink-3 hover:text-ink",
            )}
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                transition={spring.snappy}
                className="absolute inset-0 rounded-full border border-line bg-surface shadow-sm"
              />
            )}
            <span className="relative flex items-center gap-1.5 [&_svg]:size-4">
              {o.icon}
              {o.label}
              {o.count !== undefined && (
                <span
                  className={cn(
                    "tabular min-w-5 rounded-full px-1.5 text-center text-[11px] leading-[18px] transition-colors",
                    active ? "bg-ink text-bg" : "bg-surface-3 text-ink-3",
                  )}
                >
                  {o.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function Stepper({
  value,
  onChange,
  min = 1,
  size = "md",
  disabled,
  label = "Quantity",
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  size?: "sm" | "md";
  disabled?: boolean;
  label?: string;
}) {
  const btn = cn(
    "press flex items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-surface hover:text-ink disabled:opacity-30",
    size === "sm" ? "size-7" : "size-9",
  );
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("inline-flex items-center rounded-full border border-line bg-surface-2 p-0.5", disabled && "opacity-50")}
    >
      <button type="button" className={btn} aria-label="Decrease" disabled={disabled || value <= min} onClick={() => onChange(value - 1)}>
        <Minus weight="bold" className="size-3.5" />
      </button>
      <span className={cn("tabular text-center font-semibold", size === "sm" ? "w-6 text-[13px]" : "w-8 text-[15px]")}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={value}
            initial={{ y: -8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 8, opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            className="inline-block"
          >
            {value}
          </motion.span>
        </AnimatePresence>
      </span>
      <button type="button" className={btn} aria-label="Increase" disabled={disabled} onClick={() => onChange(value + 1)}>
        <Plus weight="bold" className="size-3.5" />
      </button>
    </div>
  );
}
