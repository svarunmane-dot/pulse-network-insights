import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

export function IpamVerification({ onVerified }: { onVerified: () => void }) {
  const [enrollment, setEnrollment] = useState<{ id: string; qr: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <form className="max-w-md space-y-4" onSubmit={async (e) => {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const factors = await supabase.auth.mfa.listFactors();
      if (factors.error) throw factors.error;
      const factor = factors.data.totp.find((f) => f.status === "verified");
      const factorId = factor?.id ?? enrollment?.id;
      if (!factorId) {
        const enrolled = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `IPAM-${Date.now()}` });
        if (enrolled.error) throw enrolled.error;
        setEnrollment({ id: enrolled.data.id, qr: enrolled.data.totp.qr_code });
      } else {
        const result = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
        if (result.error) throw result.error;
        onVerified();
      }
    } catch { setError("Verification failed. Check your authenticator code and try again."); }
    finally { setBusy(false); }
  }}>
    <h2 className="text-xl font-semibold">Two-factor verification</h2>
    {enrollment && <div className="space-y-3"><p>Scan this code with your authenticator app.</p><img src={enrollment.qr} width={180} height={180} alt="Authenticator setup QR code" /></div>}
    <label className="block space-y-2"><span>Authenticator code</span><Input aria-label="Authenticator code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} /></label>
    <Button disabled={busy}>{busy ? "Verifying…" : "Verify / set up authenticator"}</Button>
    {error && <p role="alert" className="text-destructive">{error}</p>}
  </form>;
}