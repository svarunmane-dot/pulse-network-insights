import { createServerFn } from "@tanstack/react-start";
import { isValidHostOrIp } from "@/lib/tcp-probe";

/**
 * Public, unauthenticated one-shot TCP check used by the browser-only App Monitoring
 * page. Nothing is stored. "unknown" means the checker could not test the target and
 * must never be shown as down.
 */
export const probeTcp = createServerFn({ method: "POST" })
  .inputValidator((d: { host: string; port: number }) => {
    const host = (d.host ?? "").trim();
    const port = Number(d.port);
    if (!isValidHostOrIp(host)) throw new Error("Invalid host or IP");
    if (!Number.isInteger(port) || port < 1 || port > 65535)
      throw new Error("Invalid port");
    return { host, port };
  })
  .handler(async ({ data }) => {
    const { probeTcpTarget } = await import("@/lib/tcp-probe.server");
    const r = await probeTcpTarget(data.host, data.port, 4000);
    const status = r.state === "open" ? "up" : r.state === "closed" ? "down" : "unknown";
    return {
      status: status as "up" | "down" | "unknown",
      latency_ms: r.state === "open" ? r.ms : null,
      reason: r.reason,
      checked_at: new Date().toISOString(),
    };
  });
