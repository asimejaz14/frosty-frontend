"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { ThemeProvider, useTheme } from "next-themes";
import { useEffect, useState, type ReactNode } from "react";
import { Toaster } from "sonner";
import { DrawnCheck } from "@/components/ui/effects";
import { onDemoFlagChange, reloadHome } from "@/lib/demo";
import { registerThemeSetter } from "@/lib/theme-switch";

function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Toaster
      position="bottom-right"
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      offset={20}
      gap={10}
      visibleToasts={4}
      icons={{ success: <DrawnCheck delay={120} className="size-[18px] text-success" /> }}
      mobileOffset={{ bottom: 88 }}
      toastOptions={{
        classNames: {
          toast:
            "!rounded-2xl !border !border-line !bg-surface !text-ink !shadow-lg !font-sans",
          description: "!text-ink-2",
        },
      }}
    />
  );
}

/** Lets `switchTheme` (src/lib/theme-switch.ts) change the theme from anywhere. */
function ThemeSetterBridge() {
  const { setTheme } = useTheme();
  useEffect(() => registerThemeSetter(setTheme), [setTheme]);
  return null;
}

/** Demo mode was switched in another tab: this one follows, so it never shows the wrong data. */
function DemoModeSync() {
  useEffect(() => onDemoFlagChange(reloadHome), []);
  return null;
}

/** Keeps the mobile browser bar matched to --bg from theme.css (no duplicated hex). */
function ThemeColorSync() {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    // Wait a frame: next-themes applies the .dark class after this child effect runs.
    const id = requestAnimationFrame(() => {
      const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
      if (!bg) return;
      let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      if (!meta) {
        meta = document.createElement("meta");
        meta.name = "theme-color";
        document.head.appendChild(meta);
      }
      meta.content = bg;
    });
    return () => cancelAnimationFrame(id);
  }, [resolvedTheme]);
  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 15_000, refetchOnWindowFocus: false },
        },
      }),
  );
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <QueryClientProvider client={client}>
        <MotionConfig reducedMotion="user">
          {children}
          <ThemedToaster />
          <ThemeColorSync />
          <ThemeSetterBridge />
          <DemoModeSync />
        </MotionConfig>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
