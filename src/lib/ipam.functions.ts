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