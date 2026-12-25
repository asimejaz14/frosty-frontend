"use client";

import { animate, motion, useMotionValue, useTransform, type PanInfo } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useMediaQuery } from "@/lib/hooks";
import { spring } from "@/lib/motion";

export interface SwipeAction {
  label: string;
  icon: ReactNode;
  tone?: "danger" | "neutral";
  onAction: () => void;
}

const ACTION_WIDTH = 84;

/**
 * On touch screens, a row that slides left to show its actions, which then
 * need a tap: a swipe alone never changes anything. Every action must also be
 * reachable another way, because a mouse or keyboard gets the plain row.
 */
export function SwipeRow({ actions, children, className }: { actions: SwipeAction[]; children: ReactNode; className?: string }) {
  const touch = useMediaQuery("(pointer: coarse)");
  const root = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);
  const [open, setOpen] = useState(false);
  const width = actions.length * ACTION_WIDTH;
  const x = useMotionValue(0);
  const opacity = useTransform(x, [-width, -width / 3, 0], [1, 0.4, 0]);
  const scale = useTransform(x, [-width, 0], [1, 0.8]);
  // Hidden while closed, or a hairline of color shows at the row's edges.
  const visibility = useTransform(x, (v) => (v < 0 ? "visible" : "hidden"));

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (root.current?.contains(e.target as Node)) return;
      setOpen(false);
      animate(x, 0, spring.layout);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open, x]);

  if (!touch || !actions.length) return <>{children}</>;

  const settle = (next: boolean) => {
    setOpen(next);
    animate(x, next ? -width : 0, spring.layout);
  };
  const onDragEnd = (_: unknown, info: PanInfo) => {
    // A quick flick counts even when it is short.
    if (Math.abs(info.velocity.x) > 300) settle(info.velocity.x < 0);
    else settle(x.get() < -width / 2);
  };

  return (
    <div ref={root} className="relative overflow-hidden">
      <motion.div style={{ visibility }} className="absolute inset-y-0 right-0 flex" inert={!open}>
        {actions.map((a) => (
          <motion.button
            key={a.label}
            type="button"
            onClick={() => {
              settle(false);
              a.onAction();
            }}
            style={{ width: ACTION_WIDTH }}
            className={cn(
              "flex flex-col items-center justify-center gap-1 text-xs font-medium [&_svg]:size-5",
              a.tone === "danger" ? "bg-danger text-white" : "bg-ink text-bg",
            )}
          >
            <motion.span style={{ opacity, scale }} className="flex flex-col items-center gap-1">
              {a.icon}
              {a.label}
            </motion.span>
          </motion.button>
        ))}
      </motion.div>
      <motion.div
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: -width, right: 0 }}
        dragElastic={{ left: 0.12, right: 0 }}
        dragMomentum={false}
        style={{ x }}
        onPointerDownCapture={() => {
          dragged.current = false;
        }}
        onDragStart={() => {
          dragged.current = true;
        }}
        onDragEnd={onDragEnd}
        // The tap that ends a swipe, or closes an open row, must not open the order too.
        onClickCapture={(e) => {
          if (!dragged.current && !open) return;
          e.preventDefault();
          e.stopPropagation();
          if (!dragged.current) settle(false);
        }}
        className={cn("relative bg-surface", className)}
      >
        {children}
      </motion.div>
    </div>
  );
}
