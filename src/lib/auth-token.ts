"use client";

/**
 * Where the signed-in session token lives on this device.
 * "Remember this device" keeps it in localStorage; otherwise it lives in
 * sessionStorage and ends when the browser closes.
 */
const KEY = "frosty-pos-token";
const EXPIRED_EVENT = "frosty:session-expired";

export interface StoredToken {
  token: string;
  expiresAt: string;
}

function read(store: Storage | undefined): StoredToken | null {
  try {
    const raw = store?.getItem(KEY);
    return raw ? (JSON.parse(raw) as StoredToken) : null;
  } catch {
    return null;
  }
}

const stores = () =>
  typeof window === "undefined" ? ([] as Storage[]) : [window.localStorage, window.sessionStorage];

export function getToken(): string | null {
  for (const s of stores()) {
    const t = read(s);
    if (t && new Date(t.expiresAt).getTime() > Date.now()) return t.token;
  }
  return null;
}

export function setToken(t: StoredToken, remember: boolean) {
  clearToken();
  const [local, session] = stores();
  (remember ? local : session)?.setItem(KEY, JSON.stringify(t));
}

export function clearToken() {
  for (const s of stores()) s.removeItem(KEY);
}

/** Called by the API layer on any 401 so the app can return to sign-in. */
export function notifySessionExpired() {
  clearToken();
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EXPIRED_EVENT));
}

export function onSessionExpired(fn: () => void) {
  window.addEventListener(EXPIRED_EVENT, fn);
  return () => window.removeEventListener(EXPIRED_EVENT, fn);
}
