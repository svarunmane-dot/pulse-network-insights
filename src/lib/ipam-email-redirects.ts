// Account emails return to the owner's deployed site, even when requested in preview.
const IPAM_EMAIL_ORIGIN = "https://pulse-speed.com";
const RESET_PATH = "/reset-password";

export function ipamEmailRedirect(path: "/ipam" | "/reset-password") {
  return new URL(path, IPAM_EMAIL_ORIGIN).href;
}

/**
 * When the sign-in service ignores the requested destination, a recovery link lands on
 * whichever address it falls back to, with the recovery details after the "#". Returns
 * where that visit must continue so the reset form on the deployed site receives them.
 */
export function recoveryLinkForward(currentHref: string): string | null {
  const current = new URL(currentHref);
  if (current.pathname === RESET_PATH) return null;
  const details = new URLSearchParams(current.hash.slice(1));
  const isRecovery = details.get("type") === "recovery" && details.has("access_token");
  const isFailedLink = details.has("error_code");
  if (!isRecovery && !isFailedLink) return null;
  return `${ipamEmailRedirect(RESET_PATH)}${current.hash}`;
}
