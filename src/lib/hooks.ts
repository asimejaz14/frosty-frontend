"use client";

import { useState, useSyncExternalStore } from "react";

const noop = () => () => {};

/** True after hydration. Avoids the setState-in-effect "mounted" pattern. */
export function useMounted() {
  return useSyncExternalStore(noop, () => true, () => false);
}

/**
 * Runs `fn` during render when `value` changes (React's "adjust state on prop
 * change" pattern). Use it to reset local form state when a dialog opens.
 */
export function useOnChange<T>(value: T, fn: (next: T) => void) {
  const [prev, setPrev] = useState(value);
  if (!Object.is(prev, value)) {
    setPrev(value);
    fn(value);
  }
}

/** Reactive media query via useSyncExternalStore (false on the server). */
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
