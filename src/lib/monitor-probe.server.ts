// Server-only TCP probe helper for stored monitors. Uses the shared checker so an
// inconclusive check is never recorded as an outage.
import { probeTcpTarget } from "./tcp-probe.server";
import { probeMessage } from "./tcp-probe";

export interface ProbeResult {
  ok: boolean;
  /** True when the checker could not test the target; callers must not treat this as down. */
  inconclusive: boolean;
  ms?: number;
  error?: string;
}

export async function tcpProbe(hostname: string, port: number, timeoutMs = 4000): Promise<ProbeResult> {
  const r = await probeTcpTarget(hostname, port, timeoutMs);
  if (r.state === "open") return r.ms != null ? { ok: true, inconclusive: false, ms: r.ms } : { ok: true, inconclusive: false };
  return { ok: false, inconclusive: r.state === "unknown", error: probeMessage(r.reason) };
}
