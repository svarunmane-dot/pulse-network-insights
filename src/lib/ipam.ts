import { z } from "zod";

export const IPAM_TRIAL_DAYS = 7;
export const ipamStatusSchema = z.object({
  email: z.string().nullable(),
  status: z.enum(["new", "trial", "paid", "blocked"]),
  trialEndsAt: z.string().nullable(),
  paidUntil: z.string().nullable(),
  sessionValid: z.boolean(),
  hasAccess: z.boolean(),
  isAdmin: z.boolean(),
  adminVerified: z.boolean(),
});
export type IpamStatus = z.infer<typeof ipamStatusSchema>;
export function accessLabel(s: IpamStatus) {
  if (s.status === "blocked") return "Access blocked";
  if (!s.sessionValid) return "Signed in on another device or session revoked";
  if (!s.hasAccess) return "Access expired — contact admin";
  if (s.isAdmin) return "Administrator";
  return s.status === "paid" ? "Paid access" : "7-day trial";
}
export function ipamHead(title: string, description: string) {
  return { meta: [
    { title: `${title} — Pulse Speed` },
    { name: "description", content: description },
    { property: "og:title", content: `${title} — Pulse Speed` },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] };
}