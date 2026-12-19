"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, type ReactNode } from "react";

const Ctx = createContext<{ openNewOrder: () => void }>({ openNewOrder: () => {} });
export const useNewOrder = () => useContext(Ctx);

/**
 * Global "New order" entry point (button, tab bar and the N shortcut). It
 * opens the order page straight away; the customer and table are added there.
 */
export function NewOrderProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const openNewOrder = useCallback(() => router.push("/orders/new"), [router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
      if (e.key.toLowerCase() === "n" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        openNewOrder();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openNewOrder]);

  return <Ctx.Provider value={{ openNewOrder }}>{children}</Ctx.Provider>;
}
