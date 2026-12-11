import assert from "node:assert/strict";
import { test } from "node:test";
import { createHmac, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

// Explicit integration test: uses disposable confirmed accounts only; never
// changes production auth configuration, existing accounts, or managed tables.
function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required for live IPAM integration tests`);
  return value;
}
function client(key: string) {
  return createClient<Database>(required("SUPABASE_URL"), key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
      headers.set("apikey", key);
      return fetch(input, { ...init, headers });
    } },
  });
}
const admin = client(required("SUPABASE_SERVICE_ROLE_KEY"));
type Fixture = { user: SupabaseClient<Database>; id: string; email: string; password: string };
async function withAccount(run: (fixture: Fixture) => Promise<void>) {
  const email = `ipam-integration-${randomUUID()}@example.com`;
  const password = `${randomUUID()}-Aa1!`;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.equal(created.error, null);
  const id = created.data.user?.id;
  assert.ok(id);
  const user = client(required("SUPABASE_PUBLISHABLE_KEY"));
  try {
    const signed = await user.auth.signInWithPassword({ email, password });
    assert.equal(signed.error, null);
    const claimed = await user.rpc("ipam_claim_session");
    assert.equal(claimed.error, null);
    assert.deepEqual(claimed.data, { accepted: true });
    await run({ user, id, email, password });
  } finally {
    await admin.from("ipam_admin_audit").delete().eq("actor_id", id);
    await admin.from("ipam_licenses").delete().or(`user_id.eq.${id},issued_by.eq.${id}`);
    await admin.from("ipam_admin_audit").delete().eq("subject_id", id);
    await admin.from("ipam_subnets").delete().eq("user_id", id);
    await admin.from("ipam_roles").delete().eq("user_id", id);
    await admin.from("ipam_memberships").delete().eq("user_id", id);
    await admin.auth.admin.deleteUser(id);
  }
}
async function status(user: SupabaseClient<Database>) {
  const result = await user.rpc("ipam_access_status");
  assert.equal(result.error, null);
  assert.ok(result.data && typeof result.data === "object" && !Array.isArray(result.data));
  return result.data;
}
function totp(secret: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0, value = 0;
  const bytes: number[] = [];
  for (const char of secret.toUpperCase().replace(/=+$/, "")) {
    const digit = alphabet.indexOf(char);
    assert.ok(digit >= 0);
    value = (value << 5) | digit; bits += 5;
    if (bits >= 8) { bits -= 8; bytes.push((value >>> bits) & 255); }
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const hash = createHmac("sha1", Buffer.from(bytes)).update(counter).digest();
  const tail = hash[19]; assert.notEqual(tail, undefined);
  const offset = (tail ?? 0) & 15;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, "0");
}

test("IPAM trial is available immediately and lasts exactly seven days", async () => withAccount(async ({ user, id }) => {
  const row = await admin.from("ipam_memberships").select("trial_started_at,trial_ends_at").eq("user_id", id).single();
  assert.equal(row.error, null); assert.ok(row.data);
  assert.equal((Date.parse(row.data.trial_ends_at) - Date.parse(row.data.trial_started_at)) / 86400000, 7);
  assert.equal((await status(user))["hasAccess"], true);
}));

test("expired trials deny private IPAM data", async () => withAccount(async ({ user, id }) => {
  const inserted = await user.from("ipam_subnets").insert({ name: "Trial subnet", network: "10.210.0.0/24" });
  assert.equal(inserted.error, null);
  const changed = await admin.from("ipam_memberships").update({ trial_ends_at: new Date(Date.now() - 1000).toISOString() }).eq("user_id", id);
  assert.equal(changed.error, null);
  assert.equal((await status(user))["hasAccess"], false);
  const rows = await user.from("ipam_subnets").select("id");
  assert.equal(rows.error, null); assert.deepEqual(rows.data, []);
}));

test("one active session: a new login invalidates the previous IPAM session", async () => withAccount(async ({ user, email, password }) => {
  const second = client(required("SUPABASE_PUBLISHABLE_KEY"));
  assert.equal((await second.auth.signInWithPassword({ email, password })).error, null);
  assert.equal((await second.rpc("ipam_claim_session")).error, null);
  assert.equal((await status(second))["hasAccess"], true);
  assert.equal((await status(user))["hasAccess"], false);
  const old = await user.rpc("ipam_claim_session");
  assert.equal(old.error, null);
  assert.deepEqual(old.data, { accepted: false, reason: "session_replaced" });
}));

test("users cannot grant roles or extend their own trial", async () => withAccount(async ({ user, id }) => {
  assert.ok((await user.from("ipam_roles").insert({ user_id: id })).error);
  const before = await status(user);
  await user.from("ipam_memberships").update({ trial_ends_at: new Date(Date.now() + 100 * 86400000).toISOString() }).eq("user_id", id);
  assert.equal((await status(user))["trialEndsAt"], before["trialEndsAt"], "No UPDATE policy may silently affect zero rows, but must never extend the trial");
  assert.ok((await user.rpc("ipam_admin_set_access", { target: id, action: "paid" })).error);
}));

test("IPAM subnets remain private to their owner", async () => withAccount(async ({ user }) => withAccount(async ({ user: other }) => {
  assert.equal((await other.from("ipam_subnets").insert({ name: "Private", network: "10.211.0.0/24" })).error, null);
  const rows = await user.from("ipam_subnets").select("id");
  assert.equal(rows.error, null); assert.deepEqual(rows.data, []);
})));

test("allocations must be host addresses inside the owned subnet", async () => withAccount(async ({ user }) => {
  const subnet = await user.from("ipam_subnets").insert({ name: "Allocation test", network: "10.212.0.0/24" }).select("id").single();
  assert.equal(subnet.error, null); assert.ok(subnet.data);
  assert.equal((await user.from("ipam_allocations").insert({ subnet_id: subnet.data.id, address: "10.212.0.20" })).error, null);
  assert.ok((await user.from("ipam_allocations").insert({ subnet_id: subnet.data.id, address: "10.213.0.20" })).error);
  assert.ok((await user.from("ipam_allocations").insert({ subnet_id: subnet.data.id, address: "10.212.0.0/24" })).error);
}));

test("admin controls require two-factor verification and activate, block, unblock and revoke access", async () => withAccount(async ({ user, id }) => withAccount(async ({ user: targetUser, id: target }) => {
  assert.ok((await user.rpc("ipam_admin_list")).error);
  assert.equal((await admin.from("ipam_roles").insert({ user_id: id })).error, null);
  assert.equal((await status(user))["hasAccess"], false);
  assert.ok((await user.rpc("ipam_admin_list")).error);
  const factor = await user.auth.mfa.enroll({ factorType: "totp" });
  assert.equal(factor.error, null); assert.ok(factor.data);
  const verified = await user.auth.mfa.challengeAndVerify({ factorId: factor.data.id, code: totp(factor.data.totp.secret) });
  assert.equal(verified.error, null);
  assert.equal((await user.rpc("ipam_admin_list")).error, null);
  assert.equal((await user.rpc("ipam_admin_set_access", { target, action: "paid" })).error, null);
  assert.equal((await status(targetUser))["status"], "paid");
  assert.equal((await status(targetUser))["hasAccess"], true);
  assert.equal((await user.rpc("ipam_admin_set_access", { target, action: "blocked" })).error, null);
  assert.equal((await status(targetUser))["hasAccess"], false);
  assert.equal((await user.rpc("ipam_admin_set_access", { target, action: "resume" })).error, null);
  assert.equal((await status(targetUser))["status"], "paid");
  assert.equal((await targetUser.rpc("ipam_claim_session")).data && (await status(targetUser))["hasAccess"], false, "Unblock does not restore a revoked session");
  assert.equal((await user.rpc("ipam_admin_set_access", { target, action: "revoke-session" })).error, null);
  const audit = await user.from("ipam_admin_audit").select("action").eq("subject_id", target);
  assert.equal(audit.error, null);
  assert.deepEqual(audit.data?.map((a) => a.action).sort(), ["blocked", "paid", "resume", "revoke-session"]);
})));

async function becomeVerifiedAdmin(user: SupabaseClient<Database>, id: string) {
  assert.equal((await admin.from("ipam_roles").insert({ user_id: id })).error, null);
  const factor = await user.auth.mfa.enroll({ factorType: "totp" });
  assert.equal(factor.error, null); assert.ok(factor.data);
  assert.equal((await user.auth.mfa.challengeAndVerify({ factorId: factor.data.id, code: totp(factor.data.totp.secret) })).error, null);
}
function licenseId(data: unknown) {
  assert.ok(data && typeof data === "object" && !Array.isArray(data));
  const id = (data as Record<string, unknown>)["id"];
  assert.equal(typeof id, "string");
  return id as string;
}

test("only a verified administrator can issue a license", async () => withAccount(async ({ user, id }) => withAccount(async ({ id: target }) => {
  assert.ok((await user.rpc("ipam_admin_issue_license", { target })).error);
  assert.ok((await user.rpc("ipam_admin_issue_license", { target: id })).error);
  assert.equal((await admin.from("ipam_licenses").select("id").in("user_id", [id, target])).data?.length, 0);
})));

test("a license gives paid access once, only to the account it was issued for", async () => withAccount(async ({ user, id }) => withAccount(async ({ user: owner, id: target }) => withAccount(async ({ user: stranger }) => {
  await becomeVerifiedAdmin(user, id);
  const until = new Date(Date.now() + 30 * 86400000).toISOString();
  const issued = await user.rpc("ipam_admin_issue_license", { target, until_at: until });
  assert.equal(issued.error, null);
  const license = licenseId(issued.data);
  assert.deepEqual((await stranger.rpc("ipam_redeem_license", { license_id: license })).data, { ok: false, reason: "invalid" });
  assert.equal((await status(stranger))["status"], "trial");
  assert.equal((await status(owner))["status"], "trial");
  const redeemed = await owner.rpc("ipam_redeem_license", { license_id: license });
  assert.equal(redeemed.error, null);
  const after = await status(owner);
  assert.equal(after["status"], "paid"); assert.equal(after["hasAccess"], true);
  assert.equal(Date.parse(String(after["paidUntil"])), Date.parse(until));
  assert.deepEqual((await owner.rpc("ipam_redeem_license", { license_id: license })).data, { ok: false, reason: "used" });
}))));

test("a cancelled license and a blocked account cannot activate paid access", async () => withAccount(async ({ user, id }) => withAccount(async ({ user: owner, id: target }) => {
  await becomeVerifiedAdmin(user, id);
  const first = licenseId((await user.rpc("ipam_admin_issue_license", { target })).data);
  assert.equal((await user.rpc("ipam_admin_revoke_license", { license_id: first })).error, null);
  assert.deepEqual((await owner.rpc("ipam_redeem_license", { license_id: first })).data, { ok: false, reason: "revoked" });
  assert.equal((await status(owner))["status"], "trial");
  const second = licenseId((await user.rpc("ipam_admin_issue_license", { target })).data);
  assert.equal((await user.rpc("ipam_admin_set_access", { target, action: "blocked" })).error, null);
  assert.ok((await owner.rpc("ipam_redeem_license", { license_id: second })).error, "a blocked account has no current IPAM session");
  assert.equal((await status(owner))["status"], "blocked");
})));

const restoreFile = [
  { name: "From backup", network: "10.220.0.0/24", vlan: 20, site: "HQ", notes: "", addresses: [
    { address: "10.220.0.10", hostname: "kept", status: "in-use", notes: "" },
    { address: "10.220.0.11", hostname: "new", status: "reserved", notes: "" },
  ] },
  { name: "Second", network: "10.221.0.0/24", vlan: null, site: "", notes: "", addresses: [{ address: "10.221.0.5", hostname: "", status: "reserved", notes: "" }] },
];
async function seedWorkspace(user: SupabaseClient<Database>) {
  const subnet = await user.from("ipam_subnets").insert({ name: "Current", network: "10.220.0.0/24" }).select("id").single();
  assert.equal(subnet.error, null); assert.ok(subnet.data);
  assert.equal((await user.from("ipam_allocations").insert({ subnet_id: subnet.data.id, address: "10.220.0.10", hostname: "current" })).error, null);
  assert.equal((await user.from("ipam_subnets").insert({ name: "Only here", network: "10.229.0.0/24" })).error, null);
}
async function workspace(user: SupabaseClient<Database>) {
  const subnets = await user.from("ipam_subnets").select("name").order("name");
  const addresses = await user.from("ipam_allocations").select("hostname").order("address");
  assert.equal(subnets.error, null); assert.equal(addresses.error, null);
  return { subnets: subnets.data?.map((s) => s.name), hostnames: addresses.data?.map((a) => a.hostname) };
}

test("restoring a backup adds what is missing and leaves existing records unchanged", async () => withAccount(async ({ user }) => {
  await seedWorkspace(user);
  const restored = await user.rpc("ipam_restore_backup", { payload: restoreFile, replace_existing: false });
  assert.equal(restored.error, null);
  assert.deepEqual(restored.data, { subnetsAdded: 1, subnetsExisting: 1, addressesAdded: 2, addressesExisting: 1 });
  assert.deepEqual(await workspace(user), { subnets: ["Current", "Only here", "Second"], hostnames: ["current", "new", ""] });
}));

test("replacing with a backup removes only the caller's current records", async () => withAccount(async ({ user }) => withAccount(async ({ user: other }) => {
  await seedWorkspace(user); await seedWorkspace(other);
  const restored = await user.rpc("ipam_restore_backup", { payload: restoreFile, replace_existing: true });
  assert.equal(restored.error, null);
  assert.deepEqual(restored.data, { subnetsAdded: 2, subnetsExisting: 0, addressesAdded: 3, addressesExisting: 0 });
  assert.deepEqual(await workspace(user), { subnets: ["From backup", "Second"], hostnames: ["kept", "new", ""] });
  assert.deepEqual(await workspace(other), { subnets: ["Current", "Only here"], hostnames: ["current"] });
})));

test("a faulty backup changes nothing, even when replacing", async () => withAccount(async ({ user }) => {
  await seedWorkspace(user);
  const faulty = [restoreFile[0], { ...restoreFile[1], addresses: [{ address: "10.99.0.5", hostname: "", status: "reserved", notes: "" }] }];
  assert.ok((await user.rpc("ipam_restore_backup", { payload: faulty, replace_existing: true })).error);
  assert.deepEqual(await workspace(user), { subnets: ["Current", "Only here"], hostnames: ["current"] });
}));

test("an account without IPAM access cannot restore a backup", async () => withAccount(async ({ user, id }) => {
  assert.equal((await admin.from("ipam_memberships").update({ status: "blocked" }).eq("user_id", id)).error, null);
  assert.equal((await status(user))["hasAccess"], false);
  assert.ok((await user.rpc("ipam_restore_backup", { payload: restoreFile, replace_existing: false })).error);
  assert.equal((await admin.from("ipam_subnets").select("id").eq("user_id", id)).data?.length, 0);
}));
