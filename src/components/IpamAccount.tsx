import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";

export function IpamSignOut() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <div><Button variant="outline" disabled={busy} onClick={async () => {
    setBusy(true); setError("");
    try {
      await client.cancelQueries(); client.clear();
      const result = await supabase.auth.signOut();
      if (result.error) throw result.error;
      await navigate({ to: "/ipam", replace: true });
    } catch { setError("Could not sign out. Please try again."); }
    finally { setBusy(false); }
  }}><LogOut />Sign out</Button>{error && <p role="alert">{error}</p>}</div>;
}