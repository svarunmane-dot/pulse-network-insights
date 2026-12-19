import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseBackup, restoreSummary, BACKUP_MAX_SUBNETS } from './ipam-backup';

const subnet = { id: 's1', name: 'LAN', network: '10.0.0.0/24', vlan: 10, site: 'HQ', notes: '' };
const address = { id: 'a1', subnetId: 's1', address: '10.0.0.5', hostname: 'core', status: 'in-use', notes: '' };
const file = (subnets: unknown[] = [subnet], allocations: unknown[] = [address]) => ({ app: 'Pulse Speed IPAM', exportedAt: '2026-12-11T00:00:00.000Z', subnets, allocations });
const error = (input: unknown) => { const r = parseBackup(input); assert.equal(r.ok, false); return r.ok ? '' : r.error; };

test('an exported backup is accepted with addresses grouped under their subnet', () => {
  const r = parseBackup(file());
  assert.deepEqual(r, { ok: true, exportedAt: '2026-12-11T00:00:00.000Z', addressCount: 1, subnets: [{ name: 'LAN', network: '10.0.0.0/24', vlan: 10, site: 'HQ', notes: '', addresses: [{ address: '10.0.0.5', hostname: 'core', status: 'in-use', notes: '' }] }] });
});
test('files from anything other than Pulse Speed IPAM are rejected', () => {
  assert.match(error({ ...file(), app: 'Other' }), /not a Pulse Speed IPAM backup/);
  assert.match(error('text'), /not a Pulse Speed IPAM backup/);
  assert.match(error({ app: 'Pulse Speed IPAM', subnets: [subnet] }), /not a Pulse Speed IPAM backup/);
});
test('a backup with an invalid subnet is rejected whole', () => {
  assert.match(error(file([subnet, { ...subnet, id: 's2', network: '10.0.1.1/24' }])), /Subnet 2/);
  assert.match(error(file([{ ...subnet, vlan: 5000 }])), /Subnet 1/);
});
test('an address outside its subnet or without a subnet is rejected', () => {
  assert.match(error(file([subnet], [{ ...address, address: '10.0.9.5' }])), /outside its subnet/);
  assert.match(error(file([subnet], [{ ...address, subnetId: 'missing' }])), /not in the backup/);
  assert.match(error(file([subnet], [{ ...address, status: 'free' }])), /Address 1/);
});
test('duplicate subnets and duplicate addresses are rejected', () => {
  assert.match(error(file([subnet, { ...subnet, id: 's2' }])), /more than once/);
  assert.match(error(file([subnet], [address, { ...address, id: 'a2' }])), /more than once/);
});
test('empty and oversized backups are rejected', () => {
  assert.match(error(file([], [])), /no subnets/);
  assert.match(error(file(Array.from({ length: BACKUP_MAX_SUBNETS + 1 }, () => subnet), [])), /at most 1,000 subnets/);
});
test('the restore summary reports what was added and what was left unchanged', () => {
  assert.equal(restoreSummary({ subnetsAdded: 2, subnetsExisting: 0, addressesAdded: 1, addressesExisting: 0 }), 'Restored 2 subnets and 1 address.');
  assert.equal(restoreSummary({ subnetsAdded: 0, subnetsExisting: 1, addressesAdded: 3, addressesExisting: 2 }), 'Restored 0 subnets and 3 addresses. 1 subnet and 2 addresses already existed and were left unchanged.');
});

test('equivalent IPv6 spellings are treated as duplicates', () => {
  const v6 = { ...subnet, network: '2001:db8::/64' };
  assert.match(error(file([v6, { ...v6, id: 's2', network: '2001:0db8:0:0:0:0:0:0/64' }], [])), /more than once/);
  assert.match(error(file([v6], [{ ...address, address: '2001:db8::1' }, { ...address, address: '2001:0db8:0:0:0:0:0:1' }])), /more than once/);
});
