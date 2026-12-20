"use client";

import { flushSync } from "react-dom";

type SetTheme = (theme: string) => void;

let setter: SetTheme | null = null;

/** Called once by the theme provider so any control can switch smoothly. */
export function registerThemeSetter(fn: SetTheme) {
  setter = fn;
}

/**
 * Switch theme with a smooth transition, from any control.
 *
 * - With the View Transitions API: the new theme is revealed as a circle
 *   growing from `origin` (the tap point), or a plain crossfade when the
 *   device asks for reduced motion or there is no origin.
 * - Without it: colors fade over 300 ms via a temporary class on <html>.
 */
export function switchTheme(theme: string, origin?: { x: number; y: number } | null) {
  const set = setter;
  if (!set) return;
  const root = document.documentElement;
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (doc.startViewTransition) {
    const reveal = !!origin && !reduce;
    root.dataset.themeSwitch = reveal ? "reveal" : "fade";
    if (origin) {
      root.style.setProperty("--vt-x", `${origin.x}px`);
      root.style.setProperty("--vt-y", `${origin.y}px`);
    }
    const t = doc.startViewTransition(() => flushSync(() => set(theme))) as { finished?: Promise<void> } | undefined;
    t?.finished?.finally(() => delete root.dataset.themeSwitch);
    return;
  }

  root.classList.add("theme-fading");
  set(theme);
  window.setTimeout(() => root.classList.remove("theme-fading"), 320);
}
