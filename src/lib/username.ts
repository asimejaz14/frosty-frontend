/**
 * Staff username rule, matching the backend: a plain handle ("areeba") or an
 * email address ("adeel@frosty.com"). Stored lowercase.
 */
export const USERNAME_RE = /^[a-z0-9._@+-]{3,64}$/;

export const USERNAME_RULE = "Username needs 3 to 64 lowercase letters, numbers, dots, dashes, or an email address";

/** "@areeba" for a handle; an email address is shown as it is. */
export const displayUsername = (u: string) => (u.includes("@") ? u : `@${u}`);
