import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { classifyAddresses, probeClassified, probeMessage, safeErrorMessage, type ProbeDeps } from './tcp-probe';
import { applyMonitorCheck, type MonitorState } from './monitor-state';

const deps = (connect: ProbeDeps['connect'], webCheck: ProbeDeps['webCheck'] = async () => null): ProbeDeps => ({ connect, webCheck });
const initial: MonitorState = { lastStatus: null, lastLatency: null, lastCheckedAt: null, lastError: null, events: [] };
const check = (status: 'up' | 'down' | 'unknown') => ({ status, latency_ms: status === 'up' ? 25 : null,
  reason: status === 'up' ? 'connected' as const : status === 'down' ? 'refused' as const : 'check_unavailable' as const,
  checked_at: '2026-12-23T21:11:00Z' });

describe('shared TCP checker', () => {
  test('known-open example.com on a protected web network is open when HTTPS answers', async () => {
    let socketUsed = false;
    const r = await probeClassified('cloudflare', 'example.com', 443, 4000, deps(async () => {
      socketUsed = true; return { outcome: 'error' };
    }, async () => ({ ms: 25, status: 200 })));
    assert.equal(socketUsed, false);
    assert.deepEqual(r, { state: 'open', reason: 'web_response', ms: 25 });
  });
  test('runtime without sockets can verify a web response, labelled as such', async () => {
    assert.deepEqual(await probeClassified('public', 'example.com', 443, 4000,
      deps(null, async () => ({ ms: 25, status: 403 }))), { state: 'open', reason: 'web_response', ms: 25 });
  });
  test('missing sockets on non-web ports is unknown, not closed', async () => {
    assert.equal((await probeClassified('public', 'example.com', 22, 4000, deps(null))).state, 'unknown');
  });
  test('protected non-web ports are unknown, never down', async () => {
    assert.deepEqual(await probeClassified('cloudflare', 'example.com', 22, 4000, deps(null)), { state: 'unknown', reason: 'protected_network', ms: null });
  });
  test('lookup failure plus failed check is unknown, not a refusal', async () => {
    assert.equal((await probeClassified('unclassified', 'example.com', 443, 4000, deps(async () => ({ outcome: 'error' })))).state, 'unknown');
  });
  test('successful raw TCP connection retains handshake timing', async () => {
    assert.deepEqual(await probeClassified('public', 'example.com', 22, 4000, deps(async () => ({ outcome: 'open', ms: 10 }))), { state: 'open', reason: 'connected', ms: 10 });
  });
  test('confirmed public connection timeout is closed or filtered', async () => {
    assert.deepEqual(await probeClassified('public', 'example.com', 22, 4000, deps(async () => ({ outcome: 'timeout' }))), { state: 'closed', reason: 'no_response', ms: null });
  });
  test('checker prohibited port is unknown, not closed', async () => {
    assert.equal((await probeClassified('public', 'example.com', 25, 4000, deps(async () => ({ outcome: 'not_allowed' })))).state, 'unknown');
  });
  test('private or missing addresses never reach the connection functions', async () => {
    const unavailable = deps(async () => { throw new Error('must not connect'); }, async () => { throw new Error('must not fetch'); });
    assert.equal((await probeClassified('private', '192.168.1.1', 80, 4000, unavailable)).reason, 'private_address');
    assert.equal((await probeClassified('not_found', 'missing.example', 443, 4000, unavailable)).reason, 'host_not_found');
  });
  test('private, protected, public and missing DNS results are classified', () => {
    assert.equal(classifyAddresses(['192.168.1.1']), 'private');
    assert.equal(classifyAddresses(['127.0.0.1']), 'private');
    assert.equal(classifyAddresses(['104.16.132.229']), 'cloudflare');
    assert.equal(classifyAddresses(['2606:4700::1111']), 'cloudflare');
    assert.equal(classifyAddresses(['8.8.8.8']), 'public');
    assert.equal(classifyAddresses([]), 'not_found');
    assert.equal(classifyAddresses(null), 'unclassified');
  });
  test('proxy-generated origin failure is not an open application', async () => {
    assert.equal((await probeClassified('cloudflare', 'example.com', 443, 4000,
      deps(null, async () => ({ ms: 25, status: 522 })))).state, 'closed');
  });
});

describe('monitoring incidents', () => {
  test('unknown initial result creates no down incident', () => {
    const m = applyMonitorCheck(initial, check('unknown'));
    assert.equal(m.lastStatus, 'unknown');
    assert.deepEqual(m.events, []);
    assert.equal(m.lastConclusiveStatus, null);
  });
  test('unknown after up retains last known up and creates no incident', () => {
    const up = applyMonitorCheck(initial, check('up'));
    const unknown = applyMonitorCheck(up, check('unknown'));
    assert.deepEqual(unknown.events, up.events);
    assert.equal(unknown.lastConclusiveStatus, 'up');
    assert.deepEqual(applyMonitorCheck(unknown, check('up')).events, up.events);
  });
  test('real down after an unknown check still records the real transition', () => {
    const up = applyMonitorCheck(initial, check('up'));
    const unknown = applyMonitorCheck(up, check('unknown'));
    const down = applyMonitorCheck(unknown, check('down'));
    assert.equal(down.events[0]?.from, 'up');
    assert.equal(down.events[0]?.to, 'down');
  });
  test('recovery after down and an unknown check is recorded once', () => {
    const down = applyMonitorCheck(initial, check('down'));
    const unknown = applyMonitorCheck(down, check('unknown'));
    const up = applyMonitorCheck(unknown, check('up'));
    assert.equal(up.events[0]?.from, 'down');
    assert.equal(up.events[0]?.to, 'up');
    assert.deepEqual(applyMonitorCheck(up, check('up')).events, up.events);
  });
});

describe('safe network errors', () => {
  test('raw proxy, runtime and truncated errors are never shown', () => {
    for (const text of ['proxy request failed', 'resolves to a private or non-routable address', 'mod.connect is not a function',
      'Cloudflare Workers proxy error', 'TypeError: Failed to fetch', 'Unexpected token <', 'x'.repeat(200)]) {
      assert.equal(safeErrorMessage(new Error(text), 'Try again shortly.'), 'Try again shortly.');
      assert.notEqual(probeMessage(text), text);
    }
  });
  test('short input validation errors remain actionable', () => {
    assert.equal(safeErrorMessage(new Error('Invalid port'), 'Try again.'), 'Invalid port');
    assert.equal(safeErrorMessage(new Error('Invalid host or IP'), 'Try again.'), 'Invalid host or IP');
  });
});

test('generic proxy failures on a confirmed public address are unknown, never closed', async () => {
  assert.equal((await probeClassified('public', 'example.com', 22, 4000,
    deps(async () => ({ outcome: 'error' })))).state, 'unknown');
});
test('an explicit connection refusal can report closed', async () => {
  assert.equal((await probeClassified('public', 'example.com', 22, 4000,
    deps(async () => ({ outcome: 'refused' })))).state, 'closed');
});

test('a timeout with an unverified DNS result is inconclusive, not down', async () => {
  assert.equal((await probeClassified('unclassified', 'example.com', 22, 4000,
    deps(async () => ({ outcome: 'timeout' })))).state, 'unknown');
});
