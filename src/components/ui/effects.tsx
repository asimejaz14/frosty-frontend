"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

/** A checkmark that draws itself once when it appears. Size and color come from the class. */
export function DrawnCheck({ className, delay = 0 }: { className?: string; delay?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className={cn("shrink-0", className)}>
      <path
        d="M5 12.5l4.6 4.6L19 7.4"
        pathLength={1}
        stroke="currentColor"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="draw-path"
        style={{ animationDelay: `${delay}ms` }}
      />
    </svg>
  );
}

const GLYPHS = "ABCDEFGHKLMNPRSTUVXYZ*+";
const TICK_MS = 40;

/**
 * Text that settles letter by letter, left to right, in about half a second.
 * For rare moments only (the sign-in screen). The real text holds the space,
 * so nothing around it moves, and screen readers only ever get that.
 */
export function DecodeText({ text, className }: { text: string; className?: string }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState<string | null>(null);

  useEffect(() => {
    if (reduce) return;
    let settled = 0;
    const timer = window.setInterval(() => {
      settled += 1;
      if (settled > text.length) {
        window.clearInterval(timer);
        setShown(null);
        return;
      }
      setShown(
        [...text].map((c, i) => (i < settled || c === " " ? c : GLYPHS[Math.floor(Math.random() * GLYPHS.length)])).join(""),
      );
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [text, reduce]);

  return (
    <span className={cn("relative inline-block whitespace-nowrap", className)}>
      <span className={cn(shown !== null && "opacity-0")}>{text}</span>
      {shown !== null && (
        <span aria-hidden className="absolute left-0 top-0">
          {shown}
        </span>
      )}
    </span>
  );
}
