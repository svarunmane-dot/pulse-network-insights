import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { IpamWorkspace as SubnetWorkspace } from "@/components/IpamWorkspace";
import { useIpamAccess } from "@/components/IpamAccess";
import { IpamSignOut } from "@/components/IpamAccount";
import { Button } from "@/components/ui/button";
import { IpamVerification } from "@/components/IpamVerification";
import { IpamLicenseRedeem } from "@/components/IpamLicense";
import { useQueryClient } from "@tanstack/react-query";
import { accessLabel, ipamHead } from "@/lib/ipam";

export const Route = createFileRoute("/_authenticated/ipam-workspace")({
  head: () => ipamHead("IPAM Workspace", "Manage private IPv4 and IPv6 subnets, VLANs, sites and IP address allocations in Pulse Speed."),
  component: IpamWorkspace,
});
function IpamWorkspace() {
  const access = useIpamAccess();
  const client = useQueryClient();
  const s = access.data;
  return <section className="ipam-theme px-5 py-10"><div className="mx-auto max-w-5xl">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6"><div><p className="mb-2 text-primary">Pulse Speed / IPAM</p><h1 className="text-3xl font-bold">IPAM workspace</h1></div><IpamSignOut /></header>
    {access.error ? <p className="my-8 text-destructive" role="alert">{access.error.message}</p> : !s ? <p className="my-8">Checking access…</p> : <>
      <div className="my-8 flex gap-3"><ShieldCheck className="shrink-0 text-primary" /><div><h2 className="text-xl font-semibold">{accessLabel(s)}</h2><p className="mt-2 break-all text-muted-foreground">{s.email}</p>{s.status === "trial" && <p className="mt-2">Trial ends {s.trialEndsAt ? new Date(s.trialEndsAt).toLocaleString() : "—"}</p>}{s.status === "paid" && <p className="mt-2">{s.paidUntil ? `Paid until ${new Date(s.paidUntil).toLocaleString()}` : "Paid access — no scheduled expiry"}</p>}</div></div>
      {s.isAdmin && !s.adminVerified ? <IpamVerification onVerified={() => { void client.invalidateQueries({ queryKey: ["ipam"] }); }} /> : !s.hasAccess ? <div className="space-y-4 border-t border-border py-6"><p>Your saved data is retained, but IPAM access is unavailable.</p><Button asChild><a href="mailto:pulse.speeed@gmail.com?subject=Pulse%20Speed%20IPAM%20access">Contact admin</a></Button><Button asChild variant="outline"><Link to="/ipam">Return to account</Link></Button>{s.sessionValid && s.status !== "blocked" && s.status !== "new" && <IpamLicenseRedeem />}</div> : <>{s.isAdmin && <Button asChild className="mb-6"><Link to="/ipam-admin">Manage IPAM users</Link></Button>}<SubnetWorkspace />{!s.isAdmin && s.status === "trial" && <IpamLicenseRedeem />}</>}
    </>}
  </div></section>;
}