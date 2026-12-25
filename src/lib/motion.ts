import type { Transition, Variants } from "motion/react";

/** Shared motion vocabulary. Keep UI motion under ~300ms; springs for layout. */
export const ease = {
  out: [0.23, 1, 0.32, 1],
  inOut: [0.77, 0, 0.175, 1],
  drawer: [0.32, 0.72, 0, 1],
} as const;

export const spring = {
  /** Indicators, toggles, small layout moves. */
  snappy: { type: "spring", duration: 0.32, bounce: 0.1 } satisfies Transition,
  /** Dialogs, sheets, larger surfaces. */
  soft: { type: "spring", duration: 0.45, bounce: 0.08 } satisfies Transition,
  /** List reorder / insert. */
  layout: { type: "spring", duration: 0.38, bounce: 0 } satisfies Transition,
};

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 10, filter: "blur(2px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.32, ease: ease.out } },
};

export const staggerParent = (stagger = 0.04, delay = 0): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: stagger, delayChildren: delay } },
});

/** Entry/exit for rows in a list that changes (orders, ticket lines). */
export const listItem = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.24, ease: ease.out } },
  exit: { opacity: 0, x: -12, transition: { duration: 0.16, ease: ease.out } },
};

/**
 * Exit for a removed row: it fades while its space closes, so the rows below
 * glide up instead of jumping. The row's padding goes too.
 */
export const collapse = {
  opacity: 0,
  height: 0,
  paddingTop: 0,
  paddingBottom: 0,
  overflow: "hidden",
  transition: { duration: 0.3, ease: ease.drawer, opacity: { duration: 0.16 } },
};

/**
 * Rows that rise in one after another, quickly: 30 ms apart, with the delay
 * capped so even a long list is fully in within about half a second. Rows
 * mounted later (search results, a new order) rise in the same way.
 */
export function rowIn(i: number) {
  return {
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0, transition: { duration: 0.26, ease: ease.out, delay: Math.min(i, 14) * 0.03 } },
  };
}
