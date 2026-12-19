"use client";

import { Moon, Sun } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useTheme } from "next-themes";
import { flushSync } from "react-dom";
import { IconButton } from "@/components/ui/button";
import { useMounted } from "@/lib/hooks";

/**
 * Light/dark toggle. The new theme is revealed as a circle growing from
 * the button (View Transitions API), with a plain swap as fallback.
 */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();
  const dark = mounted && resolvedTheme === "dark";

  function toggle(e: React.MouseEvent<HTMLButtonElement>) {
    const next = dark ? "light" : "dark";
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!doc.startViewTransition || reduce) {
      setTheme(next);
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    document.documentElement.style.setProperty("--vt-x", `${r.left + r.width / 2}px`);
    document.documentElement.style.setProperty("--vt-y", `${r.top + r.height / 2}px`);
    doc.startViewTransition(() => flushSync(() => setTheme(next)));
  }

  return (
    <IconButton label={dark ? "Switch to light mode" : "Switch to dark mode"} onClick={toggle}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={dark ? "moon" : "sun"}
          initial={{ opacity: 0, rotate: -70, scale: 0.6 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          exit={{ opacity: 0, rotate: 70, scale: 0.6 }}
          transition={{ type: "spring", duration: 0.4, bounce: 0.2 }}
          className="flex"
        >
          {dark ? <Moon weight="bold" /> : <Sun weight="bold" />}
        </motion.span>
      </AnimatePresence>
    </IconButton>
  );
}
