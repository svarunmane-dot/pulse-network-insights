import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ipamHead } from "@/lib/ipam";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ipamHead(
    "Reset IPAM Password",
    "Choose a new password for your private Pulse Speed IPAM account using your secure recovery link.",
  ),
  component: ResetPasswordPage,
});

function hasRecoveryHash() {
  return new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery";
}

function ResetPasswordPage() {
  const queryClient = useQueryClient();
  const [checking, setChecking] = useState(true);
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const recoveryHash = hasRecoveryHash();
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (!active || event !== "PASSWORD_RECOVERY") return;
      setRecoveryReady(true);
      setChecking(false);
      setError("");
    });
    const timer = window.setTimeout(() => {
      void (async () => {
        const { data } = await supabase.auth.getSession();
        if (!active) return;
        setChecking(false);
        if (recoveryHash && data.session) {
          setRecoveryReady(true);
          setError("");
        } else {
          setError(recoveryHash
            ? "This password reset link is invalid or has expired. Request a new link from the IPAM sign-in page."
            : "This password reset link is missing or invalid. Request a new link from the IPAM sign-in page.");
        }
      })();
    }, 1500);
    return () => {
      active = false;
      window.clearTimeout(timer);
      listener.subscription.unsubscribe();
    };
  }, []);

  async function resetPassword(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (password !== confirmation) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      await queryClient.cancelQueries();
      queryClient.clear();
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      setPassword("");
      setConfirmation("");
      setRecoveryReady(false);
      setMessage("Your password has been changed. You can now sign in with your new password.");
    } catch {
      setError("Unable to change your password. Request a new reset link and try again.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="ipam-theme px-5 py-12"><div className="mx-auto max-w-xl">
    <div className="mb-8 flex items-center gap-3 text-primary"><KeyRound size={28} /><span className="font-semibold">Pulse Speed / IPAM</span></div>
    <h1 className="text-3xl font-bold">Reset your IPAM password</h1>
    <p className="mt-3 text-muted-foreground">Use the recovery link sent to your account email, then choose a new password.</p>
    <div className="mt-8 border-t border-border pt-6">
      {message ? <div className="space-y-5"><p role="status" className="text-primary">{message}</p><Button asChild><Link to="/ipam">Return to IPAM sign in</Link></Button></div> : checking ? <p role="status">Checking your recovery link…</p> : recoveryReady ? <form className="space-y-4" onSubmit={(event) => { void resetPassword(event); }}>
        <label className="block space-y-2"><span>New password</span><Input type="password" minLength={12} autoComplete="new-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        <label className="block space-y-2"><span>Confirm new password</span><Input type="password" minLength={12} autoComplete="new-password" required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>
        <p className="text-sm text-muted-foreground">Use at least 12 characters.</p>
        <Button className="w-full" disabled={busy}>{busy ? "Changing password…" : "Change password"}</Button>
      </form> : <div className="space-y-5"><p className="text-muted-foreground">A fresh recovery link is required before you can change your password.</p><Button asChild variant="outline"><Link to="/ipam">Request a new reset link</Link></Button></div>}
      {error && <p role="alert" className="mt-4 text-destructive">{error}</p>}
    </div>
  </div></section>;
}
