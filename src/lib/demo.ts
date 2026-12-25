/**
 * Demo mode: the whole portal runs on dummy data kept in this browser's
 * localStorage (`src/lib/mock`), and nothing is sent to the server.
 *
 * The mode is read once, when the page loads, and changing it reloads the
 * page. That way no screen, cache or half-finished request can mix demo and
 * real data. Each mode keeps its own sign-in (see auth-token.ts), so leaving
 * the demo returns to the real session.
 */
const FLAG = "frosty-pos-demo";

/** Whether this build has a real server to go back to. Without one, the app is always a demo. */
export const HAS_SERVER = process.env.NEXT_PUBLIC_API_MODE === "http";

function read() {
  if (!HAS_SERVER) return true;
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(FLAG) === "on";
  } catch {
    return false;
  }
}

/** True when this page is running on demo data. In rendered output, use it only after mounting. */
export const DEMO = read();

/** Saves the choice for this device. The caller loads a page afterwards. */
export function saveDemoFlag(on: boolean) {
  if (on) window.localStorage.setItem(FLAG, "on");
  else window.localStorage.removeItem(FLAG);
}

/** Runs `fn` when another tab switches the mode. */
export function onDemoFlagChange(fn: () => void) {
  const handler = (e: StorageEvent) => {
    if (HAS_SERVER && e.key === FLAG) fn();
  };
  window.addEventListener("storage", handler);
  return () => window.removeEventListener("storage", handler);
}

/** Opens the dashboard with a full page load, which is what makes a mode change take effect. */
export function reloadHome() {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a client-side navigation would keep the old mode
  window.location.assign("/");
}
