"use client";

import { DEMO } from "./demo";

/**
 * Where the signed-in session lives on this device.
 * "Keep me signed in" keeps it in localStorage; otherwise it lives in
 * sessionStorage and ends when the browser closes.
 *
 * The backend issues a short-lived access token (`token`) and a rotating
 * refresh token. The mock adapter issues only the access token.
 */
const DEMO_KEY = "frosty-pos-demo-token";
/** The demo has its own sign-in, so switching it on never touches the real one. */
const KEY = DEMO ? DEMO_KEY : "frosty-pos-token";
const EXPIRED_EVENT = "frosty:session-expired";

export interface StoredSession {
  token: string;
  expiresAt: string;
  refreshToken?: string | null;
  refreshExpiresAt?: string | null;
}

const stores = () =>
  typeof window === "undefined" ? ([] as Storage[]) : [window.localStorage, window.sessionStorage];

function read(store: Storage): StoredSession | null {
  try {
    const raw = store.getItem(KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

const notExpired = (iso?: string | null) => !!iso && new Date(iso).getTime() > Date.now();

/** The stored session and the storage it lives in, if any. */
function find(): { session: StoredSession; store: Storage } | null {
  for (const store of stores()) {
    const session = read(store);
    if (session) return { session, store };
  }
  return null;
}

/** The access token, if it hasn't expired. */
export function getToken(): string | null {
  const s = find()?.session;
  return s && notExpired(s.expiresAt) ? s.token : null;
}

/** A refresh token that can still be exchanged for a new access token. */
export function getRefreshToken(): string | null {
  const s = find()?.session;
  return s?.refreshToken && notExpired(s.refreshExpiresAt) ? s.refreshToken : null;
}

/** True while the device holds a usable access token or refresh token. */
export function hasSession(): boolean {
  return !!getToken() || !!getRefreshToken();
}

export function setToken(s: StoredSession, remember: boolean) {
  clearToken();
  const [local, session] = stores();
  (remember ? local : session)?.setItem(KEY, JSON.stringify(s));
}

/** Signs the demo in from outside it, just before the page reloads into demo mode. */
export function saveDemoSession(s: StoredSession) {
  window.localStorage.setItem(DEMO_KEY, JSON.stringify(s));
}

/** Saves a refreshed session in the same storage the current one is in. */
export function replaceSession(s: StoredSession) {
  const current = find();
  const store = current?.store ?? stores()[1];
  store?.setItem(KEY, JSON.stringify(s));
}

export function clearToken() {
  for (const s of stores()) s.removeItem(KEY);
}

/** Called by the API layer when the session can't be restored, so the app returns to sign-in. */
export function notifySessionExpired() {
  clearToken();
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EXPIRED_EVENT));
}

export function onSessionExpired(fn: () => void) {
  window.addEventListener(EXPIRED_EVENT, fn);
  return () => window.removeEventListener(EXPIRED_EVENT, fn);
}
