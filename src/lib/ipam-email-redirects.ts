// Account emails return to the owner's deployed site, even when requested in preview.
const IPAM_EMAIL_ORIGIN = "https://pulse-speed.com";

export function ipamEmailRedirect(path: "/ipam" | "/reset-password") {
  return new URL(path, IPAM_EMAIL_ORIGIN).href;
}