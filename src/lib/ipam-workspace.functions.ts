import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { allocationSchema, subnetSchema, containsAddress } from './ipam-addresses';
import { ipamStatusSchema } from './ipam';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

async function checkAccess(client: SupabaseClient<Database>) {
  const result = await client.rpc('ipam_access_status');
  if (result.error || !ipamStatusSchema.parse(result.data).hasAccess) throw new Error('IPAM access is unavailable. Check your account status.');
}
export const getIpamWorkspace = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await checkAccess(context.supabase);
  const subnets = [];
  const allocations = [];
  for (let offset = 0; ; offset += 1000) {
    const r = await context.supabase.from('ipam_subnets').select('id,name,network,vlan,site,notes').order('id').range(offset, offset + 999);
    if (r.error) throw new Error('Unable to load subnets. Please try again.');
    subnets.push(...(r.data ?? []).map(s => ({ ...s, network: String(s.network) })));
    if ((r.data?.length ?? 0) < 1000) break;
  }
  for (let offset = 0; ; offset += 1000) {
    const r = await context.supabase.from('ipam_allocations').select('id,subnet_id,address,hostname,status,notes').order('id').range(offset, offset + 999);
    if (r.error) throw new Error('Unable to load addresses. Please try again.');
    allocations.push(...(r.data ?? []).map(a => ({ id: a.id, subnetId: a.subnet_id, address: String(a.address).replace(/\/(32|128)$/, ''), hostname: a.hostname, status: a.status, notes: a.notes })));
    if ((r.data?.length ?? 0) < 1000) break;
  }
  return { subnets, allocations };
});
export const saveIpamSubnet = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(subnetSchema).handler(async ({ context, data }) => {
  await checkAccess(context.supabase);
  const { id, ...values } = data;
  const result = id ? await context.supabase.from('ipam_subnets').update(values).eq('id', id).select('id').single() : await context.supabase.from('ipam_subnets').insert(values).select('id').single();
  if (result.error) throw new Error('Subnet could not be saved. Check for a duplicate network or addresses outside the changed network.');
  return result.data;
});
export const saveIpamAllocation = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(allocationSchema).handler(async ({ context, data }) => {
  await checkAccess(context.supabase);
  const subnet = await context.supabase.from('ipam_subnets').select('network').eq('id', data.subnetId).single();
  if (subnet.error || !containsAddress(String(subnet.data.network), data.address)) throw new Error('Address must be within the selected subnet.');
  const values = { subnet_id: data.subnetId, address: data.address, hostname: data.hostname, status: data.status, notes: data.notes };
  const result = data.id ? await context.supabase.from('ipam_allocations').update(values).eq('id', data.id).select('id').single() : await context.supabase.from('ipam_allocations').insert(values).select('id').single();
  if (result.error) throw new Error('Address could not be saved. It may already be allocated in this subnet.');
  return result.data;
});
export const deleteIpamRecord = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(z.object({ id: z.string().uuid(), kind: z.enum(['subnet', 'address']) })).handler(async ({ context, data }) => {
  await checkAccess(context.supabase);
  const result = await context.supabase.from(data.kind === 'subnet' ? 'ipam_subnets' : 'ipam_allocations').delete().eq('id', data.id).select('id').single();
  if (result.error) throw new Error('Unable to delete this record. Refresh and try again.');
  return { ok: true };
});
