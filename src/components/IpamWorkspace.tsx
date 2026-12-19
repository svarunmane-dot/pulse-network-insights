import { Suspense, useRef, useState } from 'react';
import { useMutation, useSuspenseQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Plus, Pencil, Trash2, Search, Network, ArrowLeft, Download, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { getIpamWorkspace, saveIpamSubnet, saveIpamAllocation, deleteIpamRecord, restoreIpamBackup } from '@/lib/ipam-workspace.functions';
import { parseBackup, restoreSummary, BACKUP_MAX_BYTES } from '@/lib/ipam-backup';
import { capacity, subnetSchema, allocationSchema, type Subnet, type Allocation } from '@/lib/ipam-addresses';

type Editor = { kind: 'subnet'; row?: Subnet } | { kind: 'address'; subnetId: string; row?: Allocation };
type Deletion = { id: string; kind: 'subnet' | 'address'; name: string };
type Restore = { fileName: string; backup: unknown; exportedAt: string | null; subnets: number; addresses: number; replace: boolean; confirmed: boolean };

export function IpamWorkspace() {
  return <Suspense fallback={<p className="py-8 text-muted-foreground" role="status">Loading your networks…</p>}><Workspace /></Suspense>;
}
function Workspace() {
  const load = useServerFn(getIpamWorkspace);
  const saveSubnet = useServerFn(saveIpamSubnet);
  const saveAddress = useServerFn(saveIpamAllocation);
  const remove = useServerFn(deleteIpamRecord);
  const restoreBackup = useServerFn(restoreIpamBackup);
  const restoreMutation = useMutation({ mutationFn: restoreBackup });
  const fileInput = useRef<HTMLInputElement>(null);
  const [restore, setRestore] = useState<Restore | null>(null);
  const [importError, setImportError] = useState('');
  const client = useQueryClient();
  const { data } = useSuspenseQuery({ queryKey: ['ipam', 'workspace'], queryFn: () => load(), retry: false, staleTime: 0 });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [deletion, setDeletion] = useState<Deletion | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const selected = data.subnets.find(s => s.id === selectedId);
  const q = search.toLowerCase().trim();
  const networks = data.subnets.filter(s => [s.name, s.network, s.site, s.vlan ?? ''].join(' ').toLowerCase().includes(q));
  const addresses = data.allocations.filter(a => a.subnetId === selectedId && [a.address, a.hostname, a.status, a.notes].join(' ').toLowerCase().includes(q));
  const allocated = data.allocations.filter(a => a.subnetId === selectedId).length;
  const stats = selected ? capacity(selected.network, allocated) : null;
  function open(value: Editor) { setError(''); setEditor(value); }
  function exportBackup() {
    const backup = { app: 'Pulse Speed IPAM', exportedAt: new Date().toISOString(), subnets: data.subnets, allocations: data.allocations };
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url; link.download = `pulse-speed-ipam-${backup.exportedAt.slice(0, 10)}.json`;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    setNotice('Backup downloaded.');
  }
  async function chooseBackup(file: File | undefined) {
    setNotice(''); setImportError(''); setError('');
    if (!file) return;
    if (file.size > BACKUP_MAX_BYTES) { setImportError('This file is too large to be an IPAM backup.'); return; }
    let backup: unknown;
    try { backup = JSON.parse(await file.text()); } catch { setImportError('This file could not be read. Choose a backup exported from Pulse Speed IPAM.'); return; }
    const check = parseBackup(backup);
    if (!check.ok) { setImportError(check.error); return; }
    setRestore({ fileName: file.name, backup, exportedAt: check.exportedAt, subnets: check.subnets.length, addresses: check.addressCount, replace: false, confirmed: false });
  }
  async function runRestore() {
    if (!restore || (restore.replace && !restore.confirmed)) return;
    setBusy(true); setError('');
    try {
      const result = await restoreMutation.mutateAsync({ data: { replace: restore.replace, backup: restore.backup } });
      if (restore.replace) { setSelectedId(null); setSearch(''); }
      await refresh(restoreSummary(result)); setRestore(null);
    } catch (err) { setError(err instanceof Error ? err.message : 'The backup could not be restored. Nothing was changed.'); } finally { setBusy(false); }
  }
  async function refresh(message: string) { await client.invalidateQueries({ queryKey: ['ipam', 'workspace'] }); setNotice(message); }
  return <div className="border-t border-border py-6">
    <div className="mb-6 grid grid-cols-3 divide-x divide-border border-b border-border pb-6">
      {[['Subnets', data.subnets.length], ['Reserved', data.allocations.filter(a => a.status === 'reserved').length], ['In use', data.allocations.filter(a => a.status === 'in-use').length]].map(([label, count]) => <div key={label} className="px-3 first:pl-0"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{count}</p></div>)}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">{selected && <Button variant="ghost" size="icon" aria-label="Back to subnets" title="Back to subnets" onClick={() => { setSelectedId(null); setSearch(''); }}><ArrowLeft /></Button>}<div><h2 className="break-words text-xl font-semibold">{selected ? selected.name : 'Your subnets'}</h2>{selected && <p className="mt-1 break-all font-mono text-sm text-muted-foreground">{selected.network}</p>}</div></div>
      <div className="flex flex-wrap gap-2"><input ref={fileInput} type="file" accept="application/json,.json" className="hidden" aria-label="Backup file" onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; void chooseBackup(file); }} /><Button variant="outline" onClick={() => fileInput.current?.click()}><Upload size={16} />Import backup</Button><Button variant="outline" disabled={!data.subnets.length} onClick={exportBackup}><Download size={16} />Export backup</Button><Button onClick={() => open(selected ? { kind: 'address', subnetId: selected.id } : { kind: 'subnet' })}><Plus size={16} />{selected ? 'Allocate address' : 'Add subnet'}</Button></div>
    </div>
    {selected && stats && <div className="mt-5 border-y border-border py-4"><div className="flex flex-wrap gap-x-6 gap-y-2 text-sm"><span><strong>{allocated}</strong> allocated</span><span><strong>{stats.total}</strong> total addresses</span><span className="text-muted-foreground">{selected.site || 'No site'}{selected.vlan !== null ? ` · VLAN ${selected.vlan}` : ''}</span></div>{selected.notes && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-muted-foreground">{selected.notes}</p>}</div>}
    <div className="relative my-5 max-w-md"><Search className="absolute left-3 top-3 text-muted-foreground" size={16} /><Input aria-label={selected ? 'Search addresses' : 'Search subnets'} placeholder={selected ? 'Search addresses, hostnames, status…' : 'Search networks, sites, VLANs…'} className="pl-9" value={search} onChange={e => setSearch(e.target.value)} /></div>
    {notice && <p role="status" className="mb-4 text-sm text-primary">{notice}</p>}
    {importError && <p role="alert" className="mb-4 text-sm text-destructive">{importError}</p>}
    {selected ? addresses.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b border-border text-muted-foreground"><tr>{['IP address', 'Hostname', 'Status', 'Notes', ''].map((h,i) => <th key={i} className="px-3 py-3 font-medium first:pl-0">{h}</th>)}</tr></thead><tbody>{addresses.sort((a,b) => a.address.localeCompare(b.address, undefined, { numeric: true })).map(a => <tr key={a.id} className="border-b border-border"><td className="py-4 pr-3 font-mono">{a.address}</td><td className="max-w-48 break-words px-3 py-4">{a.hostname || '—'}</td><td className="whitespace-nowrap px-3 py-4"><span className={a.status === 'in-use' ? 'text-primary' : 'text-muted-foreground'}>{a.status === 'in-use' ? 'In use' : 'Reserved'}</span></td><td className="max-w-64 break-words px-3 py-4 text-muted-foreground">{a.notes || '—'}</td><td className="py-3"><div className="flex"><Button variant="ghost" size="icon" title="Edit address" aria-label={`Edit ${a.address}`} onClick={() => open({ kind:'address',subnetId:selected.id,row:a })}><Pencil size={15} /></Button><Button variant="ghost" size="icon" title="Delete address" aria-label={`Delete ${a.address}`} onClick={() => { setError(''); setDeletion({ id:a.id,kind:'address',name:a.address }); }}><Trash2 size={15} /></Button></div></td></tr>)}</tbody></table></div> : <p className="py-12 text-muted-foreground">{q ? 'No matching addresses.' : 'No addresses allocated yet.'}</p> : networks.length ? <div className="grid gap-4 md:grid-cols-2">{networks.map(s => {
      const count = data.allocations.filter(a => a.subnetId === s.id).length;
      return <article key={s.id} className="rounded-lg border border-border bg-card p-5"><div className="flex items-start justify-between gap-2"><Network className="text-primary" size={22} /><div className="flex"><Button variant="ghost" size="icon" title="Edit subnet" aria-label={`Edit ${s.name}`} onClick={() => open({kind:'subnet',row:s})}><Pencil size={15} /></Button><Button variant="ghost" size="icon" title="Delete subnet" aria-label={`Delete ${s.name}`} onClick={() => { setError(''); setDeletion({id:s.id,kind:'subnet',name:s.name}); }}><Trash2 size={15} /></Button></div></div><h3 className="mt-2 break-words text-lg font-semibold">{s.name}</h3><p className="mt-1 break-all font-mono text-sm text-primary">{s.network}</p><p className="mt-3 break-words text-sm text-muted-foreground">{s.site || 'No site'}{s.vlan !== null ? ` · VLAN ${s.vlan}` : ''}</p><div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3"><span className="text-sm text-muted-foreground">{count} allocated</span><Button variant="outline" onClick={() => { setSelectedId(s.id);setSearch('');setNotice(''); }}>View addresses</Button></div></article>;
    })}</div> : <div className="py-12 text-muted-foreground"><Network className="mb-4" size={28} /><p>{q ? 'No matching subnets.' : 'No subnets yet.'}</p></div>}
    <Dialog open={editor !== null} onOpenChange={v => { if (!v && !busy) setEditor(null); }}><DialogContent className="ipam-theme !min-h-0 max-h-[85dvh] overflow-y-auto"><DialogTitle>{editor?.row ? 'Edit' : 'Add'} {editor?.kind === 'subnet' ? 'subnet' : 'address'}</DialogTitle><DialogDescription>{editor?.kind === 'subnet' ? 'Network details' : selected?.network}</DialogDescription>{editor && <form key={editor.row?.id ?? editor.kind} className="space-y-4" onSubmit={async e => {
      e.preventDefault(); setError(''); setBusy(true);
      const form = new FormData(e.currentTarget);
      const value = (key:string) => String(form.get(key) ?? '');
      try {
        if (editor.kind === 'subnet') {
          const input = subnetSchema.safeParse({ ...(editor.row ? {id:editor.row.id}:{}),name:value('name'),network:value('network'),vlan:value('vlan') ? Number(value('vlan')) : null,site:value('site'),notes:value('notes') });
          if (!input.success) throw new Error(input.error.issues[0]?.message ?? 'Check network details.');
          await saveSubnet({data:input.data});
        } else {
          const input = allocationSchema.safeParse({ ...(editor.row ? {id:editor.row.id}:{}),subnetId:editor.subnetId,address:value('address'),hostname:value('hostname'),status:value('status'),notes:value('notes') });
          if (!input.success) throw new Error(input.error.issues[0]?.message ?? 'Check address details.');
          await saveAddress({data:input.data});
        }
        await refresh('Saved successfully.');setEditor(null);
      } catch (err) { setError(err instanceof Error ? err.message : 'Unable to save.'); } finally { setBusy(false); }
    }}>
      {editor.kind === 'subnet' ? <><label className="block space-y-2"><span>Name</span><Input name="name" required maxLength={100} defaultValue={editor.row?.name ?? ''} autoFocus /></label><label className="block space-y-2"><span>Network CIDR</span><Input name="network" required placeholder="10.0.0.0/24" defaultValue={editor.row?.network ?? ''} /></label><div className="grid grid-cols-2 gap-3"><label className="block space-y-2"><span>VLAN</span><Input name="vlan" type="number" min={1} max={4094} defaultValue={editor.row?.vlan ?? ''} /></label><label className="block space-y-2"><span>Site</span><Input name="site" maxLength={200} defaultValue={editor.row?.site ?? ''} /></label></div></> : <><label className="block space-y-2"><span>IP address</span><Input name="address" required defaultValue={editor.row?.address ?? ''} autoFocus /></label><label className="block space-y-2"><span>Hostname</span><Input name="hostname" maxLength={253} defaultValue={editor.row?.hostname ?? ''} /></label><label className="block space-y-2"><span>Status</span><Select name="status" defaultValue={editor.row?.status ?? 'reserved'}><SelectTrigger aria-label="Status"><SelectValue /></SelectTrigger><SelectContent className="ipam-theme !min-h-0"><SelectItem value="reserved">Reserved</SelectItem><SelectItem value="in-use">In use</SelectItem></SelectContent></Select></label></>}
      <label className="block space-y-2"><span>Notes</span><Textarea name="notes" maxLength={2000} defaultValue={editor.row?.notes ?? ''} /></label>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}<div className="flex justify-end gap-3"><Button type="button" variant="outline" disabled={busy} onClick={() => setEditor(null)}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button></div>
    </form>}</DialogContent></Dialog>
    <Dialog open={restore !== null} onOpenChange={v => { if (!v && !busy) setRestore(null); }}><DialogContent className="ipam-theme !min-h-0 max-h-[85dvh] overflow-y-auto"><DialogTitle>Restore backup</DialogTitle><DialogDescription className="break-words">{restore?.fileName}</DialogDescription>{restore && <div className="space-y-4">
      <p className="text-sm">This backup holds <strong>{restore.subnets.toLocaleString('en-US')}</strong> {restore.subnets === 1 ? 'subnet' : 'subnets'} and <strong>{restore.addresses.toLocaleString('en-US')}</strong> {restore.addresses === 1 ? 'address' : 'addresses'}{restore.exportedAt && !Number.isNaN(Date.parse(restore.exportedAt)) ? `, exported on ${new Date(restore.exportedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}.</p>
      <fieldset className="space-y-3" disabled={busy}><legend className="mb-2 text-sm font-medium">How should it be restored?</legend>
        <label className="flex cursor-pointer gap-3 rounded-lg border border-border p-3"><input type="radio" name="restore-mode" className="mt-1" checked={!restore.replace} onChange={() => setRestore({ ...restore, replace: false, confirmed: false })} /><span><span className="block font-medium">Add what is missing</span><span className="block text-sm text-muted-foreground">Keeps everything you have now. Subnets and addresses that already exist are left unchanged.</span></span></label>
        <label className="flex cursor-pointer gap-3 rounded-lg border border-border p-3"><input type="radio" name="restore-mode" className="mt-1" checked={restore.replace} onChange={() => setRestore({ ...restore, replace: true })} /><span><span className="block font-medium">Replace everything</span><span className="block text-sm text-muted-foreground">Deletes your current subnets and addresses, then loads the backup.</span></span></label>
      </fieldset>
      {restore.replace && <label className="flex cursor-pointer gap-3 text-sm text-destructive"><input type="checkbox" className="mt-1" checked={restore.confirmed} disabled={busy} onChange={e => setRestore({ ...restore, confirmed: e.target.checked })} /><span>Permanently delete my current {data.subnets.length.toLocaleString('en-US')} {data.subnets.length === 1 ? 'subnet' : 'subnets'} and {data.allocations.length.toLocaleString('en-US')} {data.allocations.length === 1 ? 'address' : 'addresses'} first.</span></label>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-3"><Button variant="outline" disabled={busy} onClick={() => setRestore(null)}>Cancel</Button><Button variant={restore.replace ? 'destructive' : 'default'} disabled={busy || (restore.replace && !restore.confirmed)} onClick={() => void runRestore()}>{busy ? 'Restoring…' : restore.replace ? 'Replace and restore' : 'Restore'}</Button></div>
    </div>}</DialogContent></Dialog>
    <Dialog open={deletion !== null} onOpenChange={v => { if (!v && !busy) setDeletion(null); }}><DialogContent className="ipam-theme !min-h-0"><DialogTitle>Delete {deletion?.kind}?</DialogTitle><DialogDescription className="break-words">{deletion?.name}{deletion?.kind === 'subnet' ? ' and all its allocated addresses will be permanently deleted.' : ' will be permanently deleted.'}</DialogDescription>{error && <p role="alert" className="text-destructive">{error}</p>}<div className="flex justify-end gap-3"><Button variant="outline" disabled={busy} onClick={() => setDeletion(null)}>Cancel</Button><Button variant="destructive" disabled={busy} onClick={async () => { if (!deletion) return;setBusy(true);setError('');try { await remove({ data:{ id:deletion.id,kind:deletion.kind } });if (deletion.id === selectedId) setSelectedId(null);await refresh('Deleted successfully.');setDeletion(null); } catch (err) { setError(err instanceof Error ? err.message : 'Unable to delete.'); } finally { setBusy(false); } }}>{busy ? 'Deleting…' : 'Delete'}</Button></div></DialogContent></Dialog>
  </div>;
}
