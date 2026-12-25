import { saveDemoSession } from "./auth-token";
import { reloadHome, saveDemoFlag } from "./demo";
import * as server from "./mock/server";

/** Turns the demo on for this device, already signed in as a demo colleague. */
export function startDemo() {
  saveDemoFlag(true);
  try {
    const { token, expiresAt } = server.auth.demoSession();
    server.flush();
    saveDemoSession({ token, expiresAt });
  } catch (e) {
    saveDemoFlag(false);
    throw e;
  }
  reloadHome();
}

/** Back to the real server. The demo's changes stay on this device for next time. */
export function leaveDemo() {
  server.flush();
  saveDemoFlag(false);
  reloadHome();
}
