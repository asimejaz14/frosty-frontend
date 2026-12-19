"use client";

import { Eye, EyeSlash, Warning } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { forwardRef, useState, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { inputClass } from "@/components/ui/form";

/** Password field with a show/hide toggle and a Caps Lock warning. */
export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, "type">>(
  function PasswordInput({ className, onKeyUp, onBlur, ...rest }, ref) {
    const [shown, setShown] = useState(false);
    const [caps, setCaps] = useState(false);
    return (
      <div>
        <div className="relative">
          <input
            ref={ref}
            type={shown ? "text" : "password"}
            className={cn(inputClass, "pr-12", className)}
            onKeyUp={(e) => {
              setCaps(e.getModifierState("CapsLock"));
              onKeyUp?.(e);
            }}
            onBlur={(e) => {
              setCaps(false);
              onBlur?.(e);
            }}
            {...rest}
          />
          <button
            type="button"
            onClick={() => setShown((s) => !s)}
            aria-label={shown ? "Hide password" : "Show password"}
            aria-pressed={shown}
            className="press absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-surface-3 hover:text-ink"
          >
            {shown ? <EyeSlash weight="bold" className="size-4" /> : <Eye weight="bold" className="size-4" />}
          </button>
        </div>
        <AnimatePresence initial={false}>
          {caps && (
            <motion.p
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="flex items-center gap-1.5 overflow-hidden pl-4 pt-1.5 text-xs text-warning"
            >
              <Warning weight="bold" className="size-3.5" /> Caps Lock is on
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    );
  },
);
