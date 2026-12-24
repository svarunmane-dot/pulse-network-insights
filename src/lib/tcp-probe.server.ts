// Server-only TCP reachability check shared by Port Check, TCP ping and App Monitoring.
// Outcome rules live in the browser-safe ./tcp-probe module.
import {
  classifyAddresses,
  isValidIPv4,
  probeClassified,
  type ConnectOutcome,
  type ProbeDeps,
  type ProbeResult,
  type TargetKind,
} from "./tcp-probe";

type Socket = { opened: Promise<unknown>; close: () => Promise<void> };
type SocketsModule = { connect?: (...args: unknown[]) => Socket };

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | "timeout"> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

async function loadConnect(): Promise<ProbeDeps["connect"]> {
  let mod: SocketsModule;
  try {
    // @ts-expect-error cloudflare:sockets is a Worker runtime virtual module
    mod = (await import(/* @vite-ignore */ "cloudflare:sockets")) as SocketsModule;
  } catch {
    return null;
  }
  const connect = mod.connect;
  if (typeof connect !== "function") return null;
  return async (hostname, port, timeoutMs): Promise<ConnectOutcome> => {
    const start = Date.now();
    let socket: Socket | null = null;
    // Never await close(): it can hang on a connection that never opened.
    const close = () => {
      try {
        void socket?.close().catch(() => undefined);
      } catch {
        /* noop */
      }
    };
    try {
      socket = connect({ hostname, port }, { secureTransport: "off", allowHalfOpen: false });
      const opened = await withTimeout(socket.opened.then(() => "opened" as const), timeoutMs);
      close();
      return opened === "timeout" ? { outcome: "timeout" } : { outcome: "open", ms: Date.now() - start };
    } catch (e) {
      close();
      const message = e instanceof Error ? e.message : String(e);
      console.warn(`[tcp-probe] connect ${hostname}:${port} failed: ${message}`);
      if (/prohibited|not allowed|not permitted/i.test(message)) return { outcome: "not_allowed" };
      if (/ECONNREFUSED|connection refused/i.test(message)) return { outcome: "refused" };
      return { outcome: "error" };
    }
  };
}

const webCheck: ProbeDeps["webCheck"] = async (host, port, scheme, timeoutMs) => {
  const defaultPort = scheme === "https" ? 443 : 80;
  const url = `${scheme}://${host}${port === defaultPort ? "" : `:${port}`}/`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const start = Date.now();
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "manual",
      signal: ctrl.signal,
      headers: { "User-Agent": "PulseSpeed-Checker/1.0 (+https://pulse-speed.com)" },
    });
    const ms = Date.now() - start;
    void res.body?.cancel().catch(() => undefined);
    return { ms, status: res.status };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

async function dohQuery(base: string, name: string, type: "A" | "AAAA"): Promise<string[] | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2500);
  try {
    const res = await fetch(`${base}?name=${encodeURIComponent(name)}&type=${type}`, {
      headers: { accept: "application/dns-json" },
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { Status?: number; Answer?: Array<{ type?: number; data?: string }> };
    if (json.Status !== 0 && json.Status !== 3) return null;
    const want = type === "A" ? 1 : 28;
    return (json.Answer ?? []).filter((a) => a.type === want && typeof a.data === "string").map((a) => a.data as string);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveAddresses(host: string): Promise<string[] | null> {
  if (isValidIPv4(host)) return [host];
  for (const base of ["https://cloudflare-dns.com/dns-query", "https://dns.google/resolve"]) {
    const [a, aaaa] = await Promise.all([dohQuery(base, host, "A"), dohQuery(base, host, "AAAA")]);
    if (a !== null && aaaa !== null) return [...a, ...aaaa];
    // Do not approve a hostname unless both address families were checked.
    // A partial lookup can hide a private destination or a protected edge address.
  }
  return null;
}

export interface PreparedTarget {
  host: string;
  kind: TargetKind;
  deps: ProbeDeps;
}

/** Look the target up once; reuse the result for repeated probes of the same host. */
export async function prepareTarget(host: string): Promise<PreparedTarget> {
  const [addresses, connect] = await Promise.all([resolveAddresses(host), loadConnect()]);
  return { host, kind: classifyAddresses(addresses), deps: { connect, webCheck } };
}

export function probePrepared(target: PreparedTarget, port: number, timeoutMs: number): Promise<ProbeResult> {
  return probeClassified(target.kind, target.host, port, timeoutMs, target.deps);
}

export async function probeTcpTarget(host: string, port: number, timeoutMs = 4000): Promise<ProbeResult> {
  return probePrepared(await prepareTarget(host), port, timeoutMs);
}
