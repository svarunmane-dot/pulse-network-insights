import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { KeyRound, Network, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IpamSignOut } from "@/components/IpamAccount";
import { IpamVerification } from "@/components/IpamVerification";
import { ipamHead } from "@/lib/ipam";
import { ipamEmailRedirect } from "@/lib/ipam-email-redirects";

export const Route = createFileRoute("/ipam")({
  head: () => ipamHead("IPAM Account", "Private IP address management with a seven-day trial and administrator-managed access."),
  component: IpamEntry,
});

function IpamEntry() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [mfa, setMfa] = useState(false);
  const client = useQueryClient();
  const navigate = useNavigate();
  const identity = useQuery({ queryKey: ["ipam", "identity"], queryFn: async () => {
    const { data } = await supabase.auth.getUser(); return data.user ? { email: data.user.email } : null;
  }, retry: false });
  async function continueAfterSignIn() {
    const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assurance.error) throw assurance.error;
    if (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2") { setMfa(true); return; }
    client.removeQueries({ queryKey: ["ipam", "claim"] });
    await client.invalidateQueries({ queryKey: ["ipam"] });
    await navigate({ to: "/ipam-workspace" });
  }
  async function requestPasswordReset() {
    setBusy(true); setError(""); setMessage("");
    try {
      if (!email.trim()) { setError("Enter your account email first, then choose Forgot password."); return; }
      const result = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: ipamEmailRedirect("/reset-password"),
      });
      if (result.error) throw result.error;
      setMessage("If an account exists for that email, a password reset link has been sent. Check your inbox and spam folder.");
    } catch { setError("Unable to request a password reset right now. Please try again."); }
    finally { setBusy(false); }
  }
  return <section className="ipam-theme px-5 py-12"><div className="mx-auto max-w-5xl">
    <div className="mb-8 flex items-center gap-3 text-primary"><Network size={28} /><span className="font-semibold">Pulse Speed / IPAM</span></div>
    <h1 className="text-3xl font-bold">Your IPAM account</h1>
    <p className="mt-3 max-w-xl text-muted-foreground">7-day free trial. Continued access is activated by your administrator. One active sign-in at a time.</p>
    <div className="mt-10 grid gap-10 md:grid-cols-2">
      <div className="space-y-6">
        <div className="flex gap-3"><ShieldCheck className="shrink-0 text-primary" /><div><h2 className="font-semibold">Private access</h2><p className="mt-2 text-sm text-muted-foreground">IPAM accounts are separate from the public network tools.</p></div></div>
        <div className="flex gap-3"><KeyRound className="shrink-0 text-primary" /><div><h2 className="font-semibold">Administrator-managed</h2><p className="mt-2 text-sm text-muted-foreground">After your trial, contact the administrator to arrange paid access.</p><a className="mt-3 inline-block text-sm text-primary underline" href="mailto:pulse.speeed@gmail.com?subject=Pulse%20Speed%20IPAM%20access">Contact admin</a></div></div>
      </div>
      <div className="border-t border-border pt-6 md:border-l md:border-t-0 md:pl-8 md:pt-0">
        {mfa ? <IpamVerification onVerified={() => { setMfa(false); void continueAfterSignIn(); }} /> : identity.data ? <div className="space-y-5"><h2 className="text-xl font-semibold">Signed in</h2><p className="break-all">{identity.data.email}</p><Button onClick={() => { void continueAfterSignIn().catch(() => setError("Unable to continue. Please sign in again.")); }}>Open IPAM</Button><IpamSignOut /></div> : <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true); setError(""); setMessage("");
          try {
            if (mode === "signup") {
              const result = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: ipamEmailRedirect("/ipam") } });
              if (result.error) throw result.error;
              if (!result.data.session) { setMessage("Check your email to confirm your account, then sign in here to start your trial."); return; }
            } else {
              const result = await supabase.auth.signInWithPassword({ email: email.trim(), password });
              if (result.error) throw result.error;
            }
            await continueAfterSignIn();
          } catch { setError("Unable to sign in or create the account. Check your details and email confirmation, then try again."); }
          finally { setBusy(false); }
        }}>
          <h2 className="text-xl font-semibold">{mode === "signin" ? "Sign in to IPAM" : "Create your IPAM account"}</h2>
          <label className="block space-y-2"><span>Email</span><Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label className="block space-y-2"><span>Password</span><Input type="password" minLength={mode === "signup" ? 12 : 8} autoComplete={mode === "signup" ? "new-password" : "current-password"} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <Button disabled={busy || identity.isPending} className="w-full">{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}</Button>
          {mode === "signin" && <Button type="button" variant="link" className="w-full" disabled={busy || identity.isPending} onClick={() => { void requestPasswordReset(); }}>Forgot password?</Button>}
          <Button type="button" variant="link" disabled={busy} onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(""); setMessage(""); }}>{mode === "signin" ? "Create an account" : "Already registered? Sign in"}</Button>
        </form>}
        {message && <p role="status" className="mt-4 text-primary">{message}</p>}
        {error && <p role="alert" className="mt-4 text-destructive">{error}</p>}
      </div>
    </div><Button asChild variant="link" className="mt-10"><Link to="/">Back to public tools</Link></Button>
  </div></section>;
}