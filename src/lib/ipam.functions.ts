import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ipamStatusSchema } from "./ipam";

export const claimIpamSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const identity = await context.supabase.auth.getUser();
    if (identity.error || identity.data.user?.id !== context.userId) throw new Error("Please sign in again.");
    const { data, error } = await context.supabase.rpc("ipam_claim_session");
    if (error) throw new Error("Unable to activate IPAM. Confirm your email and try again.");
    return z.object({ accepted: z.boolean(), reason: z.string().optional() }).parse(data);
  });

export const getIpamStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const identity = await context.supabase.auth.getUser();
    if (identity.error || identity.data.user?.id !== context.userId) throw new Error("Please sign in again.");
    const { data, error } = await context.supabase.rpc("ipam_access_status");
    if (error) throw new Error("IPAM access is temporarily unavailable. Please try again.");
    return ipamStatusSchema.parse(data);
  });

export const listIpamMembers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const identity = await context.supabase.auth.getUser();
    if (identity.error || identity.data.user?.id !== context.userId) throw new Error("Please sign in again.");
    const { data, error } = await context.supabase.rpc("ipam_admin_list");
    if (error) throw new Error("IPAM administrator access and two-factor verification are required.");
    return (data ?? []).map((m) => ({ userId: m.user_id, email: m.email, status: m.status,
      trialEndsAt: m.trial_ends_at, paidUntil: m.paid_until, createdAt: m.created_at,
      sessionActive: m.active_session_id !== null }));
  });

export const setIpamAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ userId: z.string().uuid(), action: z.enum(["paid", "blocked", "resume", "revoke-session"]),
    paidUntil: z.string().datetime().nullable().default(null) }))
  .handler(async ({ context, data }) => {
    const identity = await context.supabase.auth.getUser();
    if (identity.error || identity.data.user?.id !== context.userId) throw new Error("Please sign in again.");
    const { error } = await context.supabase.rpc("ipam_admin_set_access", {
      target: data.userId, action: data.action, ...(data.paidUntil ? { until_at: data.paidUntil } : {}),
    });
    if (error) throw new Error("Access could not be changed. Check administrator verification and the expiry date.");
    return { ok: true };
  });
const issuedLicenseSchema = z.object({ id: z.string().uuid(), userId: z.string().uuid(), email: z.string(), paidUntil: z.string().nullable(), issuedAt: z.string() });
const iso = (value: string | null) => (value ? new Date(value).toISOString() : null);

export const issueIpamLicense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ userId: z.string().uuid(), paidUntil: z.string().datetime().nullable().default(null) }))
  .handler(async ({ context, data }) => {
    const identity = await context.supabase.auth.getUser();
    if (identity.error || identity.data.user?.id !== context.userId) throw new Error("Please sign in again.");
    const { loadLicenseKeys } = await import("./ipam-license.server");
    const { signLicense } = await import("./ipam-license");
    const keys = await loadLicenseKeys();
    const { data: row, error } = await context.supabase.rpc("ipam_admin_issue_license", {
      target: data.userId, ...(data.paidUntil ? { until_at: data.paidUntil } : {}),
    });
    if (error) throw new Error("License could not be issued. Check administrator verification and the end date.");
    const issued = issuedLicenseSchema.parse(row);
    const paidUntil = iso(issued.paidUntil);
    const key = await signLicense(keys.privateKey, { v: 1, lid: issued.id, uid: issued.userId, exp: paidUntil, iat: new Date(issued.issuedAt).toISOString() });
    return { id: issued.id, key, email: issued.email, paidUntil };
  });

export const listIpamLicenses = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const identity = await context.supabase.auth.getUser();
    if (identity.error || identity.data.user?.id !== context.userId) throw new Error("Please sign in again.");
    const { data, error } = await context.supabase.rpc("ipam_admin_licenses");
    if (error) throw new Error("IPAM administrator access and two-factor verification are required.");
    return (data ?? []).map((l) => ({ id: l.id, email: l.email, paidUntil: l.paid_until, issuedAt: l.issued_at,
      state: l.revoked_at ? "cancelled" as const : l.redeemed_at ? "used" as const : l.paid_until && Date.parse(l.paid_until) <= Date.now() ? "expired" as const : "unused" as const }));
  });

export const showIpamLicenseKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const identity = await context.supabase.auth.getUser();
    if (identity.error || identity.data.user?.id !== context.userId) throw new Error("Please sign in again.");
    const { loadLicenseKeys } = await import("./ipam-license.server");
    const { signLicense } = await import("./ipam-license");
    const list = await context.supabase.rpc("ipam_admin_licenses");
    if (list.error) throw new Error("IPAM administrator access and two-factor verification are required.");
    const row = (list.data ?? []).find((l) => l.id === data.id);
    if (!row || row.revoked_at || row.redeemed_at) throw new Error("This license is no longer available.");
    const keys = await loadLicenseKeys();
    const key = await signLicense(keys.privateKey, { v: 1, lid: row.id, uid: row.user_id, exp: iso(row.paid_until), iat: new Date(row.issued_at).toISOString() });
    return { id: row.id, key, email: row.email, paidUntil: iso(row.paid_until) };
  });

export const revokeIpamLicense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const identity = await context.supabase.auth.getUser();
    if (identity.error || identity.data.user?.id !== context.userId) throw new Error("Please sign in again.");
    const { error } = await context.supabase.rpc("ipam_admin_revoke_license", { license_id: data.id });
    if (error) throw new Error("License could not be cancelled. It may already be used or cancelled.");
    return { ok: true };
  });

const redeemMessages: Record<string, string> = {
  malformed: "That does not look like a Pulse Speed IPAM license key.",
  signature: "This license key is not valid.",
  expired: "This license key has passed its end date. Contact the admin for a new one.",
  account: "This license key was issued for a different account.",
  invalid: "This license key is not valid for this account.",
  revoked: "This license key was cancelled. Contact the admin.",
  used: "This license key has already been used.",
};
export const redeemIpamLicense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ key: z.string().trim().min(1).max(1000) }))
  .handler(async ({ context, data }) => {
    const identity = await context.supabase.auth.getUser();
    if (identity.error || identity.data.user?.id !== context.userId) throw new Error("Please sign in again.");
    const { loadLicenseKeys } = await import("./ipam-license.server");
    const { verifyLicense } = await import("./ipam-license");
    const fail = (reason: string) => ({ ok: false, message: redeemMessages[reason] ?? "This license key could not be used." });
    const check = await verifyLicense(data.key, (await loadLicenseKeys()).publicKey);
    if (!check.ok) return fail(check.reason);
    if (check.payload.uid !== context.userId) return fail("account");
    const result = await context.supabase.rpc("ipam_redeem_license", { license_id: check.payload.lid });
    if (result.error) throw new Error("License could not be activated. Sign in again and retry.");
    const outcome = z.object({ ok: z.boolean(), reason: z.string().optional() }).parse(result.data);
    return outcome.ok ? { ok: true, message: "License activated. Paid access is now on." } : fail(outcome.reason ?? "invalid");
  });
