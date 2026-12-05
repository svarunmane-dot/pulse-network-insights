import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IpamSignOut } from "@/components/IpamAccount";
import { IpamVerification } from "@/components/IpamVerification";
import { IpamLicenseAdmin } from "@/components/IpamLicense";
import { useIpamAccess } from "@/components/IpamAccess";
import { listIpamMembers, setIpamAccess } from "@/lib/ipam.functions";
import { ipamHead } from "@/lib/ipam";

export const Route = createFileRoute("/_authenticated/ipam-admin")({
  head: () => ipamHead("IPAM Administration", "Manage IPAM trials, paid access, blocked accounts and active sessions."), component: IpamAdmin,
});
function IpamAdmin() {
  const access = useIpamAccess();
  const list = useServerFn(listIpamMembers);
  const update = useServerFn(setIpamAccess);
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<{ userId: string; email: string; action: "paid" | "blocked" | "resume" | "revoke-session" } | null>(null);
  const [until, setUntil] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const permitted = access.data?.isAdmin && access.data?.sessionValid && access.data?.adminVerified;
  const members = useQuery({ queryKey: ["ipam", "members"], queryFn: () => list(), enabled: Boolean(permitted), retry: false });
  return <section className="ipam-theme px-5 py-10"><div className="mx-auto max-w-6xl">
    <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6"><div><p className="mb-2 text-primary">Pulse Speed / IPAM</p><h1 className="text-3xl font-bold">User access</h1></div><IpamSignOut /></header>
    {access.error ? <p role="alert">{access.error.message}</p> : !access.data ? <p>Checking administrator access…</p> : !access.data.isAdmin ? <p role="alert">Current IPAM administrator access is required.</p> : !access.data.adminVerified ? <IpamVerification onVerified={() => { void client.invalidateQueries({ queryKey: ["ipam"] }); }} /> : !access.data.sessionValid ? <p role="alert">This session is no longer active. Sign in again.</p> : <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4"><Input className="max-w-sm" placeholder="Search accounts" aria-label="Search accounts" value={search} onChange={(e) => setSearch(e.target.value)} /><p className="text-sm text-muted-foreground">{members.data?.length ?? 0} IPAM accounts</p></div>
      {members.error && <p role="alert" className="text-destructive">{members.error.message}</p>}
      {members.isPending ? <p>Loading accounts…</p> : <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="border-b border-border text-muted-foreground"><tr>{["Account", "Access", "Trial ends", "Paid until", "Actions"].map((h) => <th key={h} className="px-3 py-3 font-medium">{h}</th>)}</tr></thead><tbody>{members.data?.filter((m) => m.email.toLowerCase().includes(search.toLowerCase())).map((m) => <tr key={m.userId} className="border-b border-border"><td className="max-w-[240px] break-all px-3 py-4">{m.email}</td><td className="px-3 py-4">{m.status}</td><td className="px-3 py-4">{new Date(m.trialEndsAt).toLocaleDateString()}</td><td className="px-3 py-4">{m.paidUntil ? new Date(m.paidUntil).toLocaleDateString() : m.status === "paid" ? "No expiry" : "—"}</td><td className="px-3 py-4">{m.email === access.data?.email ? <span className="text-muted-foreground">Your account</span> : <div className="flex flex-wrap gap-2">{(["paid", m.status === "blocked" ? "resume" : "blocked", "revoke-session"] as const).map((action) => <Button key={action} size="sm" variant={action === "blocked" ? "destructive" : "outline"} disabled={busy} onClick={() => { setSelected({ userId: m.userId, email: m.email, action }); setUntil(""); setError(""); }}>{action === "paid" ? "Activate paid" : action === "blocked" ? "Block" : action === "resume" ? "Unblock" : "Revoke session"}</Button>)}</div>}</td></tr>)}</tbody></table></div>}
      <IpamLicenseAdmin members={(members.data ?? []).filter((m) => m.email !== access.data?.email).map((m) => ({ userId: m.userId, email: m.email }))} />
    </>}
    {selected && permitted && <div role="dialog" aria-modal="true" aria-label="Confirm access change" className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 p-5"><form className="w-full max-w-md space-y-5 rounded-md border border-border bg-card p-6" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError("");
      try { await update({ data: { userId: selected.userId, action: selected.action, paidUntil: until ? new Date(until).toISOString() : null } }); setMessage(`Access updated for ${selected.email}.`); setSelected(null); await client.invalidateQueries({ queryKey: ["ipam"] }); }
      catch (err) { setError(err instanceof Error ? err.message : "Unable to change access."); } finally { setBusy(false); }
    }}><h2 className="text-xl font-semibold">Confirm {selected.action === "paid" ? "paid activation" : selected.action}</h2><p className="break-all">{selected.email}</p>{selected.action === "paid" && <label className="block space-y-2"><span>Paid access end (optional)</span><Input type="datetime-local" aria-label="Paid access end" value={until} onChange={(e) => setUntil(e.target.value)} /><span className="text-sm text-muted-foreground">Leave blank for access without a scheduled expiry.</span></label>}<div className="flex gap-3"><Button disabled={busy}>{busy ? "Saving…" : "Confirm"}</Button><Button type="button" variant="outline" disabled={busy} onClick={() => setSelected(null)}>Cancel</Button></div>{error && <p role="alert" className="text-destructive">{error}</p>}</form></div>}
    {message && <p role="status" className="mt-5 text-primary">{message}</p>}
    <Button asChild variant="link" className="mt-8"><Link to="/ipam-workspace">Back to IPAM</Link></Button>
  </div></section>;
}