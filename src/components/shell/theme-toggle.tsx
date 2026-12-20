"use client";

import { Moon, Sun } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useTheme } from "next-themes";
import { IconButton } from "@/components/ui/button";
import { useMounted } from "@/lib/hooks";
import { switchTheme } from "@/lib/theme-switch";

/**
 * Light/dark toggle. The new theme is revealed as a circle growing from
 * the button; see `switchTheme`.
 */
export function ThemeToggle() {
  const { resolvedTheme } = useTheme();
  const mounted = useMounted();
  const dark = mounted && resolvedTheme === "dark";

  function toggle(e: React.MouseEvent<HTMLButtonElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    switchTheme(dark ? "light" : "dark", { x: r.left + r.width / 2, y: r.top + r.height / 2 });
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
