import ipaddr from 'ipaddr.js';
import { z } from 'zod';

export function networkInfo(network: string) {
  const [address, prefix] = ipaddr.parseCIDR(network);
  const bits = address.kind() === 'ipv4' ? 32 : 128;
  const size = 1n << BigInt(bits - prefix);
  const value = address.toByteArray().reduce((n, b) => (n << 8n) | BigInt(b), 0n);
  const start = value / size * size;
  const usable = bits === 32 && prefix < 31 ? size - 2n : size;
  return { bits, prefix, start, size, usable };
}
export function validateNetwork(value: string) {
  try {
    const info = networkInfo(value);
    const [address] = ipaddr.parseCIDR(value);
    const actual = address.toByteArray().reduce((n, b) => (n << 8n) | BigInt(b), 0n);
    return actual === info.start;
  } catch { return false; }
}
export function containsAddress(network: string, host: string) {
  try {
    if (host.includes('/')) return false;
    const info = networkInfo(network);
    const address = ipaddr.parse(host);
    if ((address.kind() === 'ipv4' ? 32 : 128) !== info.bits) return false;
    const value = address.toByteArray().reduce((n, b) => (n << 8n) | BigInt(b), 0n);
    return value >= info.start && value < info.start + info.size;
  } catch { return false; }
}
export function capacity(network: string, allocated: number) {
  const { size, usable } = networkInfo(network);
  const available = usable > BigInt(allocated) ? usable - BigInt(allocated) : 0n;
  return { total: size.toLocaleString('en-US'), usable: usable.toLocaleString('en-US'), available: available.toLocaleString('en-US'), percent: Math.min(100, Number(BigInt(allocated) * 10000n / usable) / 100) };
}
export const subnetSchema = z.object({
  id: z.string().uuid().optional(), name: z.string().trim().min(1).max(100),
  network: z.string().trim().refine(validateNetwork, 'Enter a network CIDR with no host bits, such as 10.0.0.0/24.'),
  vlan: z.number().int().min(1).max(4094).nullable(), site: z.string().trim().max(200), notes: z.string().trim().max(2000),
});
export const allocationSchema = z.object({
  id: z.string().uuid().optional(), subnetId: z.string().uuid(),
  address: z.string().trim().refine(v => !v.includes('/') && ipaddr.isValid(v), 'Enter an individual IPv4 or IPv6 address.'),
  hostname: z.string().trim().max(253), status: z.enum(['reserved', 'in-use']), notes: z.string().trim().max(2000),
});
export type Subnet = { id: string; name: string; network: string; vlan: number | null; site: string; notes: string };
export type Allocation = { id: string; subnetId: string; address: string; hostname: string; status: string; notes: string };
