import { z } from 'zod';
import ipaddr from 'ipaddr.js';
import { allocationSchema, subnetSchema, containsAddress } from './ipam-addresses';

export const BACKUP_APP = 'Pulse Speed IPAM';
export const BACKUP_MAX_SUBNETS = 1000;
export const BACKUP_MAX_ADDRESSES = 10000;
export const BACKUP_MAX_BYTES = 5 * 1024 * 1024;

const fileSchema = z.object({ app: z.string(), exportedAt: z.string().optional(), subnets: z.array(z.unknown()), allocations: z.array(z.unknown()) });
const fileSubnetSchema = subnetSchema.omit({ id: true }).extend({ id: z.string().min(1) });
const fileAddressSchema = allocationSchema.omit({ id: true, subnetId: true }).extend({ subnetId: z.string().min(1) });

export type RestoreAddress = { address: string; hostname: string; status: 'reserved' | 'in-use'; notes: string };
export type RestoreSubnet = { name: string; network: string; vlan: number | null; site: string; notes: string; addresses: RestoreAddress[] };
export type BackupCheck =
  | { ok: true; exportedAt: string | null; subnets: RestoreSubnet[]; addressCount: number }
  | { ok: false; error: string };

const fail = (error: string): BackupCheck => ({ ok: false, error });

// One validation path for the browser preview and the server: a backup is
// accepted whole or rejected whole, so a restore never applies part of a file.
export function parseBackup(input: unknown): BackupCheck {
  const file = fileSchema.safeParse(input);
  if (!file.success || file.data.app !== BACKUP_APP) return fail('This file is not a Pulse Speed IPAM backup.');
  if (file.data.subnets.length > BACKUP_MAX_SUBNETS) return fail(`A backup can hold at most ${BACKUP_MAX_SUBNETS.toLocaleString('en-US')} subnets.`);
  if (file.data.allocations.length > BACKUP_MAX_ADDRESSES) return fail(`A backup can hold at most ${BACKUP_MAX_ADDRESSES.toLocaleString('en-US')} addresses.`);
  if (!file.data.subnets.length) return fail('This backup has no subnets to restore.');

  const byId = new Map<string, RestoreSubnet>();
  const networks = new Set<string>();
  const subnets: RestoreSubnet[] = [];
  for (const [index, raw] of file.data.subnets.entries()) {
    const parsed = fileSubnetSchema.safeParse(raw);
    if (!parsed.success) return fail(`Subnet ${index + 1} in the backup is not valid: ${parsed.error.issues[0]?.message ?? 'check its details'}`);
    const { id, ...values } = parsed.data;
    const [networkAddress, prefix] = ipaddr.parseCIDR(values.network);
    values.network = `${networkAddress.toString()}/${prefix}`;
    const key = values.network;
    if (byId.has(id) || networks.has(key)) return fail(`Subnet ${values.network} appears more than once in the backup.`);
    const subnet: RestoreSubnet = { ...values, addresses: [] };
    byId.set(id, subnet); networks.add(key); subnets.push(subnet);
  }
  const seen = new Set<string>();
  for (const [index, raw] of file.data.allocations.entries()) {
    const parsed = fileAddressSchema.safeParse(raw);
    if (!parsed.success) return fail(`Address ${index + 1} in the backup is not valid: ${parsed.error.issues[0]?.message ?? 'check its details'}`);
    const { subnetId, ...values } = parsed.data;
    values.address = ipaddr.parse(values.address).toString();
    const subnet = byId.get(subnetId);
    if (!subnet) return fail(`Address ${values.address} belongs to a subnet that is not in the backup.`);
    if (!containsAddress(subnet.network, values.address)) return fail(`Address ${values.address} is outside its subnet ${subnet.network}.`);
    const key = `${subnetId} ${values.address.toLowerCase()}`;
    if (seen.has(key)) return fail(`Address ${values.address} appears more than once in subnet ${subnet.network}.`);
    seen.add(key); subnet.addresses.push(values);
  }
  return { ok: true, exportedAt: file.data.exportedAt ?? null, subnets, addressCount: file.data.allocations.length };
}

export const restoreResultSchema = z.object({ subnetsAdded: z.number(), subnetsExisting: z.number(), addressesAdded: z.number(), addressesExisting: z.number() });
export type RestoreResult = z.infer<typeof restoreResultSchema>;
const count = (n: number, word: string, plural = `${word}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? word : plural}`;
export function restoreSummary(r: RestoreResult) {
  const added = `Restored ${count(r.subnetsAdded, 'subnet')} and ${count(r.addressesAdded, 'address', 'addresses')}.`;
  const kept = r.subnetsExisting + r.addressesExisting;
  return kept ? `${added} ${count(r.subnetsExisting, 'subnet')} and ${count(r.addressesExisting, 'address', 'addresses')} already existed and were left unchanged.` : added;
}
