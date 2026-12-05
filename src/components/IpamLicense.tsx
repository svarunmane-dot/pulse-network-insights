import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { issueIpamLicense, listIpamLicenses, redeemIpamLicense, revokeIpamLicense, showIpamLicenseKey } from "@/lib/ipam.functions";

const message = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);
const day = (value: string | null) => (value ? new Date(value).toLocaleDateString() : "No end date");

export function IpamLicenseRedeem() {
  const redeem = useServerFn(redeemIpamLicense);
  const client = useQueryClient();
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  return <form className="space-y-3 border-t border-border py-6" onSubmit={async (e) => {
    e.preventDefault(); setBusy(true); setResult(null);
    try {
      const outcome = await redeem({ data: { key } });
      setResult(outcome);
      if (outcome.ok) { setKey(""); await client.invalidateQueries({ queryKey: ["ipam"] }); }
    } catch (err) { setResult({ ok: false, message: message(err, "License could not be activated.") }); }
    finally { setBusy(false); }
  }}>
    <h2 className="flex items-center gap-2 text-lg font-semibold"><KeyRound size={18} className="text-primary" />Have a license key?</h2>
    <p className="text-sm text-muted-foreground">Paste the key the admin sent you to switch this account to paid access.</p>
    <Textarea aria-label="License key" className="min-h-20 break-all font-mono text-sm" placeholder="PSIPAM1.…" value={key} onChange={(e) => setKey(e.target.value)} />
    <Button disabled={busy || !key.trim()}>{busy ? "Checking…" : "Activate license"}</Button>
    {result && <p role={result.ok ? "status" : "alert"} className={result.ok ? "text-primary" : "text-destructive"}>{result.message}</p>}
  </form>;
}

type Shown = { id: string; key: string; email: string; paidUntil: string | null };

export function IpamLicenseAdmin({ members }: { members: { userId: string; email: string }[] }) {
  const issue = useServerFn(issueIpamLicense);
  const list = useServerFn(listIpamLicenses);
  const show = useServerFn(showIpamLicenseKey);
  const revoke = useServerFn(revokeIpamLicense);
  const client = useQueryClient();
  const licenses = useQuery({ queryKey: ["ipam", "licenses"], queryFn: () => list(), retry: false });
  const [userId, setUserId] = useState("");
  const [until, setUntil] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shown, setShown] = useState<Shown | null>(null);
  const [copied, setCopied] = useState(false);
  async function run(work: () => Promise<Shown | null>, fallback: string) {
    setBusy(true); setError(""); setCopied(false);
    try { setShown(await work()); await client.invalidateQueries({ queryKey: ["ipam", "licenses"] }); }
    catch (err) { setError(message(err, fallback)); }
    finally { setBusy(false); }
  }
  return <section className="mt-12 border-t border-border pt-8">
    <h2 className="text-2xl font-bold">License keys</h2>
    <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Issue a signed key for one account and send it to that person. When they enter it, their account switches to paid access until the end date. Each key works once, only for the account it was issued for.</p>
    <form className="mt-6 flex flex-wrap items-end gap-4" onSubmit={(e) => {
      e.preventDefault();
      void run(() => issue({ data: { userId, paidUntil: until ? new Date(until).toISOString() : null } }), "License could not be issued.");
    }}>
      <label className="block min-w-[240px] flex-1 space-y-2"><span className="text-sm">Account</span>
        <Select value={userId} onValueChange={setUserId}><SelectTrigger aria-label="License account"><SelectValue placeholder="Choose an account" /></SelectTrigger><SelectContent className="ipam-theme">{members.map((m) => <SelectItem key={m.userId} value={m.userId}>{m.email}</SelectItem>)}</SelectContent></Select>
      </label>
      <label className="block space-y-2"><span className="text-sm">Paid access end (optional)</span><Input type="datetime-local" aria-label="License access end" value={until} onChange={(e) => setUntil(e.target.value)} /></label>
      <Button disabled={busy || !userId}>{busy ? "Working…" : "Issue license key"}</Button>
    </form>
    {error && <p role="alert" className="mt-4 text-destructive">{error}</p>}
    {shown && <div className="mt-6 space-y-3 rounded-md border border-border bg-card p-5">
      <p className="break-all text-sm">License key for <strong>{shown.email}</strong> — {shown.paidUntil ? `paid access until ${day(shown.paidUntil)}` : "paid access with no end date"}</p>
      <Textarea readOnly aria-label="Issued license key" className="min-h-24 break-all font-mono text-sm" value={shown.key} />
      <Button type="button" variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(shown.key); setCopied(true); } catch { setError("Could not copy. Select the key and copy it manually."); } }}><Copy size={15} />{copied ? "Copied" : "Copy key"}</Button>
    </div>}
    {licenses.error && <p role="alert" className="mt-4 text-destructive">{licenses.error.message}</p>}
    {licenses.isPending ? <p className="mt-6">Loading licenses…</p> : licenses.data?.length ? <div className="mt-6 overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><thead className="border-b border-border text-muted-foreground"><tr>{["Account", "Issued", "Paid access until", "State", "Actions"].map((h) => <th key={h} className="px-3 py-3 font-medium">{h}</th>)}</tr></thead><tbody>{licenses.data.map((l) => <tr key={l.id} className="border-b border-border">
      <td className="max-w-[240px] break-all px-3 py-4">{l.email}</td><td className="px-3 py-4">{day(l.issuedAt)}</td><td className="px-3 py-4">{day(l.paidUntil)}</td>
      <td className="px-3 py-4">{l.state === "unused" ? "Not used yet" : l.state === "used" ? "Used" : l.state === "expired" ? "Passed end date" : "Cancelled"}</td>
      <td className="px-3 py-4">{l.state === "unused" || l.state === "expired" ? <div className="flex flex-wrap gap-2">
        {l.state === "unused" && <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => show({ data: { id: l.id } }), "Key could not be shown.")}>Show key</Button>}
        <Button size="sm" variant="destructive" disabled={busy} aria-label={`Cancel license for ${l.email}`} onClick={() => void run(async () => { await revoke({ data: { id: l.id } }); return null; }, "License could not be cancelled.")}>Cancel</Button>
      </div> : <span className="text-muted-foreground">—</span>}</td>
    </tr>)}</tbody></table></div> : <p className="mt-6 text-muted-foreground">No license keys issued yet.</p>}
    <p className="mt-4 text-sm text-muted-foreground">Cancelling stops an unused key from working. To remove access after a key was used, block the account above.</p>
  </section>;
}
