// Browser-safe rules for TCP reachability checks (Port Check, TCP ping, App Monitoring).
// A check has three outcomes. "unknown" means the checker itself could not test the
// target; it must never be shown or recorded as closed or down.

export type ProbeState = "open" | "closed" | "unknown";

export type ProbeReason =
  | "connected"
  | "web_response"
  | "no_response"
  | "refused"
  | "origin_unreachable"
  | "host_not_found"
  | "private_address"
  | "protected_network"
  | "port_not_testable"
  | "check_unavailable";

export interface ProbeResult {
  state: ProbeState;
  ms: number | null;
  reason: ProbeReason;
}

export const PROBE_MESSAGES: Record<ProbeReason, string> = {
  connected: "The connection was accepted.",
  web_response:
    "Confirmed with a web request, because this host only accepts web traffic from our checker. The time shown is the full response time, not just the connection.",
  no_response:
    "No reply within the time limit. The port is closed or a firewall is dropping the connection.",
  refused: "The connection was not accepted. Nothing is reachable on this port.",
  origin_unreachable:
    "The network in front of this host answered, but the server behind it did not respond.",
  host_not_found: "This hostname does not exist or has no public address.",
  private_address:
    "This is a private or reserved address. Only public addresses can be checked from the internet.",
  protected_network:
    "This host sits behind Cloudflare, which our checker can only reach on web ports, so this port could not be tested.",
  port_not_testable: "Our checker is not allowed to connect to this port, so it could not be tested.",
  check_unavailable:
    "The check could not be completed right now. This is a problem on our side, not a result for your host.",
};

export function probeMessage(reason: string | null | undefined): string {
  return reason && reason in PROBE_MESSAGES
    ? PROBE_MESSAGES[reason as ProbeReason]
    : PROBE_MESSAGES.check_unavailable;
}

export function isValidIPv4(ip: string): boolean {
  const parts = ip.trim().split(".");
  if (parts.length !== 4) return false;
  return parts.every((p) => {
    const n = parseInt(p, 10);
    return String(n) === p && n >= 0 && n <= 255;
  });
}

export function isValidHostOrIp(s: string): boolean {
  const v = s.trim();
  if (!v || v.length > 253) return false;
  if (isValidIPv4(v)) return true;
  return /^[a-zA-Z0-9.-]+$/.test(v) && v.includes(".");
}

function v4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, p) => acc * 256 + Number(p), 0);
}

function inCidr(ip: string, cidr: string): boolean {
  const [base, bitsText] = cidr.split("/");
  const bits = Number(bitsText);
  const size = 2 ** (32 - bits);
  const start = Math.floor(v4ToInt(base ?? "0.0.0.0") / size) * size;
  const n = v4ToInt(ip);
  return n >= start && n < start + size;
}

const PRIVATE_V4 = [
  "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12",
  "192.0.0.0/24", "192.0.2.0/24", "192.168.0.0/16", "198.18.0.0/15", "198.51.100.0/24",
  "203.0.113.0/24", "224.0.0.0/3",
];

// Cloudflare's published edge ranges, plus its public resolver addresses.
const CLOUDFLARE_V4 = [
  "173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22", "141.101.64.0/18",
  "108.162.192.0/18", "190.93.240.0/20", "188.114.96.0/20", "197.234.240.0/22", "198.41.128.0/17",
  "162.158.0.0/15", "104.16.0.0/13", "104.24.0.0/14", "172.64.0.0/13", "131.0.72.0/22",
  "1.1.1.0/24", "1.0.0.0/24",
];
const CLOUDFLARE_V6 = ["2606:4700:", "2803:f800:", "2405:b500:", "2405:8100:", "2a06:98c", "2c0f:f248:", "2400:cb00:"];

export function isPrivateAddress(ip: string): boolean {
  if (isValidIPv4(ip)) return PRIVATE_V4.some((c) => inCidr(ip, c));
  const v = ip.toLowerCase();
  return v === "::1" || v === "::" || /^f[cd]/.test(v) || /^fe[89ab]/.test(v);
}

export function isCloudflareAddress(ip: string): boolean {
  if (isValidIPv4(ip)) return CLOUDFLARE_V4.some((c) => inCidr(ip, c));
  const v = ip.toLowerCase();
  return CLOUDFLARE_V6.some((p) => v.startsWith(p));
}

// Ports a plain web request can reach; value is the scheme to use.
export const WEB_PORTS: Record<number, "http" | "https"> = {
  80: "http", 8080: "http", 8880: "http", 2052: "http", 2082: "http", 2086: "http", 2095: "http",
  443: "https", 8443: "https", 2053: "https", 2083: "https", 2087: "https", 2096: "https",
};

export type TargetKind = "public" | "cloudflare" | "private" | "not_found" | "unclassified";

/** addresses: resolved addresses, [] when the name has none, null when the lookup itself failed. */
export function classifyAddresses(addresses: string[] | null): TargetKind {
  if (addresses === null) return "unclassified";
  if (addresses.length === 0) return "not_found";
  if (addresses.some(isPrivateAddress)) return "private";
  if (addresses.some(isCloudflareAddress)) return "cloudflare";
  return "public";
}

export type ConnectOutcome =
  | { outcome: "open"; ms: number }
  | { outcome: "timeout" }
  | { outcome: "refused" }
  | { outcome: "error" }
  | { outcome: "not_allowed" };

export interface ProbeDeps {
  /** Raw TCP connect; null when the runtime has no sockets. */
  connect: ((host: string, port: number, timeoutMs: number) => Promise<ConnectOutcome>) | null;
  /** Web request; resolves with timing and HTTP status, or null when nothing answered. */
  webCheck: (host: string, port: number, scheme: "http" | "https", timeoutMs: number) => Promise<{ ms: number; status: number } | null>;
}

const result = (state: ProbeState, reason: ProbeReason, ms: number | null = null): ProbeResult => ({ state, ms, reason });

export async function probeClassified(
  kind: TargetKind,
  host: string,
  port: number,
  timeoutMs: number,
  deps: ProbeDeps,
): Promise<ProbeResult> {
  if (kind === "private") return result("unknown", "private_address");
  if (kind === "not_found") return result("unknown", "host_not_found");

  let refused = false;
  if (kind !== "cloudflare" && deps.connect) {
    const r = await deps.connect(host, port, timeoutMs);
    if (r.outcome === "open") return result("open", "connected", r.ms);
    if (r.outcome === "timeout") return kind === "public"
      ? result("closed", "no_response")
      : result("unknown", "check_unavailable");
    if (r.outcome === "not_allowed") return result("unknown", "port_not_testable");
    // Only an explicit connection refusal can be called closed. Generic proxy/runtime
    // failures remain unknown, even when DNS returned a public address.
    refused = kind === "public" && r.outcome === "refused";
  }

  const scheme = WEB_PORTS[port];
  if (!scheme) {
    if (refused) return result("closed", "refused");
    return result("unknown", kind === "cloudflare" ? "protected_network" : "check_unavailable");
  }
  const web = await deps.webCheck(host, port, scheme, timeoutMs);
  const edgeError = web !== null && web.status >= 520 && web.status <= 530;
  if (web && !edgeError) return result("open", "web_response", web.ms);
  if (web && kind === "cloudflare") return result("closed", "origin_unreachable");
  if (refused) return result("closed", "refused");
  return result("unknown", "check_unavailable");
}

/**
 * Text safe to show for a failed request: our own short validation messages pass through,
 * anything that looks like a runtime, proxy or network error is replaced by the fallback.
 */
export function safeErrorMessage(e: unknown, fallback: string): string {
  const m = e instanceof Error ? e.message.trim() : "";
  if (!m || m.length > 140) return fallback;
  if (/resolves|non-routable|fetch|proxy|worker|cloudflare|https?\b|undefined|null|function|json|unexpected|server|network|socket|econn|typeerror|syntaxerror|abort|token|\bat\b .*:\d+|[{}<>]/i.test(m)) return fallback;
  return m;
}
