import { useRef, useState, type FormEvent } from 'react';
import { RegistryEditorDialog, registryFieldClass } from '@/components/ui/RegistryEditorDialog';
import { bandwidthValues } from '../profiles/profile-workspace.utils';
import type { BandwidthProfile, BandwidthProfileCreate } from '@/types';

const rateKeys = ['download_limit', 'upload_limit', 'download_burst_limit', 'upload_burst_limit', 'download_burst_threshold', 'upload_burst_threshold', 'download_min_limit', 'upload_min_limit'] as const;
const rateLabels = ['Download limit', 'Upload limit', 'Download burst limit', 'Upload burst limit', 'Download burst threshold', 'Upload burst threshold', 'Minimum download', 'Minimum upload'];
export function BandwidthProfileModal({ isOpen, onClose, onSubmit, initialData, isSubmitting }: { isOpen: boolean; onClose: () => void; onSubmit: (value: BandwidthProfileCreate) => Promise<void>; initialData?: BandwidthProfile | null; isSubmitting: boolean }) {
  const [form, setForm] = useState(() => bandwidthValues(initialData));
  const [rates, setRates] = useState(() => Object.fromEntries(rateKeys.map(key => [key, form[key] == null ? '' : String(form[key]! / 1000000)])) as Record<typeof rateKeys[number], string>);
  const [error, setError] = useState(''), [dirty, setDirty] = useState(false), [saving, setSaving] = useState(false); const lock = useRef(false);
  const change = <K extends keyof BandwidthProfileCreate>(key: K, value: BandwidthProfileCreate[K]) => { setForm(previous => ({ ...previous, [key]: value })); setDirty(true); };
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (lock.current || isSubmitting) return; setError('');
    const values = { ...form };
    for (const key of rateKeys) {
      const raw = rates[key]; const parsed = raw === '' ? null : Math.round(Number(raw) * 1000000);
      if ((key === 'download_limit' || key === 'upload_limit') && (parsed == null || parsed < 0)) { setError('Download and upload limits are required, in Mbps. Zero represents a configured zero limit.'); return; }
      if (parsed != null && (!Number.isSafeInteger(parsed) || parsed < 0)) { setError('Rates must be finite, non-negative Mbps values.'); return; }
      if (key === 'download_limit' || key === 'upload_limit') values[key] = parsed!; else values[key] = parsed;
    }
    if (!values.name.trim() || values.name.length > 64) { setError('Template name is required and must be at most 64 characters.'); return; }
    if (!Number.isInteger(values.priority) || values.priority < 1 || values.priority > 8) { setError('Priority must be a whole number from 1 to 8.'); return; }
    for (const key of ['download_burst_time', 'upload_burst_time', 'max_data_mb'] as const) if (values[key] != null && (!Number.isSafeInteger(values[key]) || values[key]! < 0)) { setError('Burst times and quota must be non-negative whole numbers, or blank.'); return; }
    lock.current = true; setSaving(true);
    try { await onSubmit({ ...values, name: values.name.trim() }); setDirty(false); onClose(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not save this template.'); }
    finally { lock.current = false; setSaving(false); }
  };
  return <RegistryEditorDialog open={isOpen} title={initialData ? `Edit QoS template: ${initialData.name}` : 'Create QoS template'} description="Rates are edited in Mbps and sent as integer bits per second. Upload and download burst windows are independent." busy={isSubmitting || saving} dirty={dirty} error={error} onClose={onClose} onSubmit={event => void save(event)} submitLabel={initialData ? 'Save template' : 'Create template'}>
    <div className="grid gap-4 sm:grid-cols-2"><label className="block space-y-2 text-[11px] text-muted-foreground"><span>Template name</span><input aria-label="Template name" maxLength={64} value={form.name} onChange={event => change('name', event.target.value)} className={registryFieldClass} /></label><label className="block space-y-2 text-[11px] text-muted-foreground"><span>Description</span><input aria-label="Description" maxLength={200} value={form.description ?? ''} onChange={event => change('description', event.target.value)} className={registryFieldClass} /></label></div>
    <div className="grid gap-4 sm:grid-cols-2">{rateKeys.map((key, index) => <label key={key} className="block space-y-2 text-[11px] text-muted-foreground"><span>{rateLabels[index]} (Mbps)</span><input aria-label={`${rateLabels[index]} (Mbps)`} type="number" min={0} step="any" value={rates[key]} onChange={event => { setRates(previous => ({ ...previous, [key]: event.target.value })); setDirty(true); }} className={registryFieldClass} placeholder={index < 2 ? 'Required' : 'Not configured'} /></label>)}</div>
    <div className="grid gap-4 sm:grid-cols-2">{(['download_burst_time', 'upload_burst_time', 'max_data_mb'] as const).map((key, index) => <label key={key} className="block space-y-2 text-[11px] text-muted-foreground"><span>{['Download burst window (seconds)', 'Upload burst window (seconds)', 'Data cap (MB)'][index]}</span><input aria-label={['Download burst window (seconds)', 'Upload burst window (seconds)', 'Data cap (MB)'][index]} type="number" min={0} step={1} value={form[key] ?? ''} onChange={event => change(key, event.target.value === '' ? null : Number(event.target.value))} className={registryFieldClass} /></label>)}<label className="block space-y-2 text-[11px] text-muted-foreground"><span>Queue priority</span><select aria-label="Queue priority" value={form.priority} onChange={event => change('priority', Number(event.target.value))} className={registryFieldClass}>{[1, 2, 3, 4, 5, 6, 7, 8].map(value => <option key={value} value={value}>{value}{value === 1 ? ' · Highest' : value === 8 ? ' · Lowest' : ''}</option>)}</select></label></div>
  </RegistryEditorDialog>;
}
