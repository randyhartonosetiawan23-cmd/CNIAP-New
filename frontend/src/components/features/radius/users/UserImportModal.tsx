'use client';

import { useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Close, DocumentImport } from '@/lib/icons/carbon';
import { getUserImportTemplate, importUsersBulk } from '@/services/radius-api';
import { useAuth } from '@/context/AuthContext';

type ImportResult = Awaited<ReturnType<typeof importUsersBulk>>;

export function UserImportModal({ isOpen, onClose, onSuccess }: { isOpen: boolean; onClose: () => void; onSuccess: () => void }) {
  const { hasPermission } = useAuth();
  const [file, setFile] = useState<File | null>(null), [skipDuplicates, setSkipDuplicates] = useState(true);
  const [pending, setPending] = useState(false), [error, setError] = useState(''), [result, setResult] = useState<ImportResult | null>(null);
  const lock = useRef(false);
  const close = () => { if (!lock.current) onClose(); };
  const upload = async () => {
    if (!file || lock.current || !hasPermission('radius:write')) return;
    if (!/\.(csv|xlsx)$/i.test(file.name)) { setError('Select a CSV or XLSX file.'); return; }
    lock.current = true; setPending(true); setError('');
    try { const response = await importUsersBulk(file, skipDuplicates); setResult(response); if (response.created) onSuccess(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not import this file.'); }
    finally { lock.current = false; setPending(false); }
  };
  const template = async (format: 'csv' | 'xlsx') => {
    if (lock.current) return;
    lock.current = true; setPending(true); setError('');
    try { await getUserImportTemplate(format); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not download the template.'); }
    finally { lock.current = false; setPending(false); }
  };
  return <Dialog open={isOpen} onOpenChange={open => { if (!open) close(); }}><DialogContent className="flex max-h-[90dvh] w-[calc(100vw-2rem)] max-w-2xl flex-col overflow-hidden rounded-none border-border bg-surface-0 p-0 [&>button]:hidden">
    <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border bg-surface-1 px-5 py-4"><div><DialogTitle className="flex items-center gap-2 text-sm font-semibold text-foreground"><DocumentImport size={16} />Import RADIUS users</DialogTitle><DialogDescription className="mt-1 text-[11px] text-muted-foreground">Provision accounts from a CSV or XLSX manifest.</DialogDescription></div><Button type="button" size="icon" variant="ghost" aria-label="Close user import" disabled={pending} onClick={close} className="h-9 w-9"><Close size={16} /></Button></div>
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
      {error && <p role="alert" className="border border-destructive/30 bg-destructive/10 p-3 text-[12px] text-destructive">{error}</p>}
      {result ? <div className="space-y-4"><div role="status" className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[['Processed', result.total_rows], ['Created', result.created], ['Skipped', result.skipped], ['Failed', result.failed]].map(([label, value]) => <div key={label} className="border border-border bg-surface-1 p-3"><p className="text-[11px] text-muted-foreground">{label}</p><strong className="text-lg text-foreground">{value}</strong></div>)}</div>
        {!!result.errors?.length && <div className="overflow-x-auto"><table className="w-full text-left text-[11px]"><thead><tr className="border-b border-border"><th className="p-2">Row</th><th className="p-2">Username</th><th className="p-2">Error</th></tr></thead><tbody>{result.errors.map((failure, index) => <tr key={index} className="border-b border-border"><td className="p-2">{failure.row}</td><td className="p-2">{failure.username}</td><td className="p-2 text-destructive">{failure.error}</td></tr>)}</tbody></table></div>}
      </div> : <>
        <label className="block space-y-2 text-[12px] text-foreground-secondary"><span>Import file</span><input aria-label="Import file" type="file" accept=".csv,.xlsx" disabled={pending} onChange={event => { setFile(event.target.files?.[0] ?? null); setError(''); }} className="block w-full border border-border bg-surface-1 p-3 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" /></label>
        <label className="flex items-center gap-2 text-[12px]"><input type="checkbox" checked={skipDuplicates} disabled={pending} onChange={event => setSkipDuplicates(event.target.checked)} />Skip existing accounts</label>
        <p className="text-[11px] leading-relaxed text-muted-foreground">Required headers: username, password. Download the server template for supported groups, metadata, and quota fields.</p>
        <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => void template('csv')}>CSV template</Button><Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => void template('xlsx')}>XLSX template</Button></div>
      </>}
    </div>
    <div className="flex shrink-0 justify-end gap-2 border-t border-border bg-surface-1 px-5 py-3"><Button type="button" size="sm" variant="outline" disabled={pending} onClick={close}>{result ? 'Close' : 'Cancel'}</Button>{!result && <Button type="button" size="sm" isLoading={pending} disabled={!file || !hasPermission('radius:write')} onClick={() => void upload()}>Import accounts</Button>}</div>
  </DialogContent></Dialog>;
}
