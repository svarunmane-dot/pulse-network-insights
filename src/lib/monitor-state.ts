import { probeMessage, type ProbeReason } from './tcp-probe';

export type MonitorStatus = 'up' | 'down' | 'unknown';
export type MonitorEvent = { at: string; from: 'up' | 'down' | null; to: 'up' | 'down'; error: string | null };
export type MonitorState = {
  lastStatus: MonitorStatus | null;
  lastConclusiveStatus?: 'up' | 'down' | null;
  lastLatency: number | null;
  lastCheckedAt: string | null;
  lastError: string | null;
  events: MonitorEvent[];
};

export function applyMonitorCheck<T extends MonitorState>(m: T, r: {
  status: MonitorStatus; latency_ms: number | null; reason: ProbeReason; checked_at: string;
}): T {
  const prior = m.lastConclusiveStatus ?? (m.lastStatus === 'unknown' ? null : m.lastStatus);
  const message = r.reason === 'connected' ? null : probeMessage(r.reason);
  // An unavailable checker is not an incident, and does not erase the last known result.
  const events = r.status === 'unknown' || prior === r.status
    ? m.events
    : [{ at: r.checked_at, from: prior, to: r.status, error: r.status === 'down' ? message : null }, ...m.events].slice(0, 50);
  return { ...m, lastStatus: r.status, lastConclusiveStatus: r.status === 'unknown' ? prior : r.status,
    lastLatency: r.latency_ms, lastCheckedAt: r.checked_at, lastError: message, events };
}
