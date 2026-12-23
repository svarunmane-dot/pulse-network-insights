import { createServerFn } from "@tanstack/react-start";
import { isValidHostOrIp, isValidIPv4, probeMessage, PROBE_MESSAGES, type ProbeReason, type ProbeState } from "@/lib/tcp-probe";

/* ============================================================
   NETWORK TOOLS – server functions
   - pingHost: TCP handshake timing (4 probes) via the shared checker
   - portCheck: single TCP check with timeout
   - traceHost: ip.sb traceroute API (free, reliable, public)
   - whoisIp: proxy ip-api.com (CORS-safe via server)
   Messages returned or thrown here are shown to visitors: never pass
   through upstream, proxy or runtime error text.
   ============================================================ */

type TcpProbeRow = { ok: boolean; ms?: number; state: ProbeState; reason: ProbeReason };

const ICMP_UNAVAILABLE = "ICMP is unavailable right now. Try TCP mode or come back shortly.";
function icmpError(error: string | undefined): string {
  const known = ["Invalid or private target.", "Too many requests, try again shortly."];
  return error && known.includes(error) ? error : ICMP_UNAVAILABLE;
}

export const pingHost = createServerFn({ method: "POST" })
  .inputValidator((d: { target: string; port?: number; mode?: string }) => {
    if (!isValidHostOrIp(d.target)) throw new Error("Invalid host or IP");
    const port = d.port ?? 443;
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid port");
    const mode = (d.mode ?? "tcp").toLowerCase();
    if (mode !== "tcp" && mode !== "icmp") throw new Error("Invalid mode");
    return { target: d.target.trim(), port, mode: mode as "tcp" | "icmp" };
  })
  .handler(async ({ data }) => {
    if (data.mode === "icmp") {
      const { icmpPing } = await import("@/lib/tunnel.server");
      const r = await icmpPing(data.target);
      if (!r.ok) throw new Error(icmpError(r.error));
      const loss = r.packetLoss != null ? Math.round(r.packetLoss <= 1 ? r.packetLoss * 100 : r.packetLoss) : r.status === "UP" ? 0 : 100;
      const up = r.status === "UP";
      const round = (v: number | null | undefined) => (v != null ? Math.round(v * 10) / 10 : null);
      return {
        target: data.target,
        port: data.port,
        mode: "icmp" as const,
        sent: 4,
        received: Math.round(4 * (1 - loss / 100)),
        loss: loss as number | null,
        min: round(r.minRtt),
        max: round(r.maxRtt),
        avg: round(r.latency),
        jitter: round(r.jitter),
        status: up ? "UP" : "DOWN",
        inconclusive: false,
        note: null as string | null,
        probes: [] as TcpProbeRow[],
      };
    }
    const { prepareTarget, probePrepared } = await import("@/lib/tcp-probe.server");
    const prepared = await prepareTarget(data.target);
    const probes: TcpProbeRow[] = [];
    for (let i = 0; i < 4; i++) {
      const r = await probePrepared(prepared, data.port, 4000);
      probes.push({ ok: r.state === "open", state: r.state, reason: r.reason, ...(r.ms != null ? { ms: r.ms } : {}) });
      // A target the checker cannot test will not become testable on a retry.
      if (r.state === "unknown") break;
    }
    // Only probes that produced a real answer count towards sent, received and loss.
    const conclusive = probes.filter((p) => p.state !== "unknown");
    const successes = conclusive.filter((p) => p.ok && typeof p.ms === "number");
    const times = successes.map((p) => p.ms!);
    const min = times.length ? Math.min(...times) : null;
    const max = times.length ? Math.max(...times) : null;
    const avg = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null;
    const inconclusive = conclusive.length === 0;
    const unknown = probes.find((p) => p.state === "unknown");
    const note = unknown
      ? probeMessage(unknown.reason)
      : probes.some((p) => p.reason === "web_response")
        ? PROBE_MESSAGES.web_response
        : null;
    return {
      target: data.target,
      port: data.port,
      mode: "tcp" as const,
      sent: conclusive.length,
      received: successes.length,
      loss: inconclusive ? null : Math.round(((conclusive.length - successes.length) / conclusive.length) * 100),
      min,
      max,
      avg,
      inconclusive,
      note,
      probes,
    };
  });

export const portCheck = createServerFn({ method: "POST" })
  .inputValidator((d: { target: string; port: number }) => {
    if (!isValidHostOrIp(d.target)) throw new Error("Invalid host or IP");
    if (!Number.isInteger(d.port) || d.port < 1 || d.port > 65535) throw new Error("Invalid port");
    return { target: d.target.trim(), port: d.port };
  })
  .handler(async ({ data }) => {
    const { probeTcpTarget } = await import("@/lib/tcp-probe.server");
    const r = await probeTcpTarget(data.target, data.port, 5000);
    return { target: data.target, port: data.port, state: r.state, ms: r.ms, reason: r.reason, message: probeMessage(r.reason) };
  });

export const traceHost = createServerFn({ method: "POST" })
  .inputValidator((d: { target: string; mode?: string }) => {
    if (!isValidHostOrIp(d.target)) throw new Error("Invalid host or IP");
    const mode = (d.mode ?? "tcp").toLowerCase();
    if (mode !== "tcp" && mode !== "icmp") throw new Error("Invalid mode");
    return { target: d.target.trim(), mode: mode as "tcp" | "icmp" };
  })
  .handler(async ({ data }) => {
    if (data.mode === "icmp") {
      const { icmpTraceroute } = await import("@/lib/tunnel.server");
      const r = await icmpTraceroute(data.target);
      if (!r.ok) return { target: data.target, ok: false, error: icmpError(r.error) };
      const lines = (r.hops ?? []).map((h, i) => {
        const n = String(h.distance ?? i + 1).padStart(2, " ");
        const rtt = h.avg_rtt != null ? `${h.avg_rtt.toFixed(1)} ms` : "*";
        const loss = h.packetLoss != null ? `  loss ${Math.round(h.packetLoss <= 1 ? h.packetLoss * 100 : h.packetLoss)}%` : "";
        return `${n}  ${h.address.padEnd(40, " ")}  ${rtt}${loss}`;
      });
      return {
        target: data.target,
        ok: true,
        output: lines.join("\n") || "no hops returned",
        provider: "ICMP",
      };
    }
    try {
      // Use ip.sb public traceroute API (free, reliable, no quota)
      const url = `https://ip.sb/api/traceroute/?host=${encodeURIComponent(data.target)}&lang=en`;
      
      const res = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        },
      });

      if (!res.ok) {
        return {
          target: data.target,
          ok: false,
          error: "The traceroute service is unavailable right now. Try again shortly.",
        };
      }

      const html = await res.text();

      // Parse HTML response to extract traceroute data
      const match = html.match(/<pre[^>]*>([\s\S]*?)<\/pre>/);
      
      if (!match || !match[1]) {
        return {
          target: data.target,
          ok: false,
          error: "No traceroute data returned",
        };
      }

      // Clean HTML entities and tags
      let output = match[1]
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&")
        .replace(/<[^>]*>/g, "")
        .trim();

      if (!output || output.length < 10) {
        return {
          target: data.target,
          ok: false,
          error: "Target unreachable or invalid",
        };
      }

      return { target: data.target, ok: true, output, provider: "ip.sb" };
    } catch (e) {
      console.warn(`[traceHost] failed: ${e instanceof Error ? e.message : String(e)}`);
      return {
        target: data.target,
        ok: false,
        error: "The traceroute service is unavailable right now. Try again shortly.",
      };
    }
  });

export const whoisIp = createServerFn({ method: "POST" })
  .inputValidator((d: { ip: string }) => {
    const v = d.ip.trim();
    if (!isValidIPv4(v)) throw new Error("Please enter a valid public IPv4 address");
    return { ip: v };
  })
  .handler(async ({ data }) => {
    const url = `http://ip-api.com/json/${encodeURIComponent(data.ip)}?fields=status,message,country,countryCode,region,regionName,city,zip,lat,lon,timezone,isp,org,as,asname,reverse,mobile,proxy,hosting,query`;
    const unavailable = "The lookup service is unavailable right now. Try again shortly.";
    const res = await fetch(url).catch(() => null);
    if (!res || !res.ok) throw new Error(unavailable);
    const json = (await res.json()) as {
      status: string;
      message?: string;
      country?: string;
      countryCode?: string;
      region?: string;
      regionName?: string;
      city?: string;
      zip?: string;
      lat?: number;
      lon?: number;
      timezone?: string;
      isp?: string;
      org?: string;
      as?: string;
      asname?: string;
      reverse?: string;
      mobile?: boolean;
      proxy?: boolean;
      hosting?: boolean;
      query?: string;
    };
    if (json.status !== "success") {
      throw new Error(
        /private|reserved/i.test(json.message ?? "")
          ? "That is a private or reserved address. Enter a public IPv4 address."
          : "No information was found for that address.",
      );
    }
    return json;
  });
