'use client';

import { useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { apiPut } from '@/lib/api-client';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { useToast } from '@/context/ToastContext';
import { Close } from '@/lib/icons/carbon';
import type { RadiusProfile } from '@/services/radius-api';

export interface GuestPortalConfig {
  enable_guest_access: boolean; guest_policy_mode: 'global' | 'per_nas'; guest_password: string;
  guest_radius_profile_id: number | null; enable_guest_cleanup: boolean; guest_retention_days: number;
}

export function GuestSettingsModal({ config, profiles, onClose, onSaved }: {
  config: GuestPortalConfig; profiles: RadiusProfile[]; onClose: () => void; onSaved: (config: GuestPortalConfig) => void;
}) {
  const [draft, setDraft] = useState(config), [dirty, setDirty] = useState(false), [saving, setSaving] = useState(false), [error, setError] = useState('');
  const lock = useRef(false);
  const { confirmWarning } = useConfirmAction(), { showSuccess } = useToast();
  const change = <K extends keyof GuestPortalConfig>(key: K, value: GuestPortalConfig[K]) => { setDraft(previous => ({ ...previous, [key]: value })); setDirty(true); };
  const close = () => {
    if (lock.current) return;
    if (dirty) confirmWarning('Discard guest policy changes?', 'These settings have not been saved.', onClose, 'Discard'); else onClose();
  };
  const save = async (apply: boolean) => {
    if (lock.current) return;
    if (draft.enable_guest_access && (draft.guest_password.length < 4 || draft.guest_password.length > 128)) { setError('Default password must contain 4–128 characters.'); return; }
    if (draft.enable_guest_cleanup && (!Number.isInteger(draft.guest_retention_days) || draft.guest_retention_days < 1 || draft.guest_retention_days > 365)) { setError('Retention must be a whole number from 1 to 365 days.'); return; }
    lock.current = true; setSaving(true); setError('');
    try {
      // Send only fields edited here; unrelated portal options are merged by the API.
      const payload: GuestPortalConfig = { enable_guest_access: draft.enable_guest_access, guest_policy_mode: draft.guest_policy_mode,
        guest_password: draft.guest_password, guest_radius_profile_id: draft.guest_radius_profile_id,
        enable_guest_cleanup: draft.enable_guest_cleanup, guest_retention_days: draft.guest_retention_days };
      const saved = await apiPut<GuestPortalConfig>('/hotspot/portal/config', payload);
      onSaved(saved); setDraft(saved); setDirty(false); showSuccess('Guest policy saved', 'Auto-registration defaults and retention settings updated.'); if (!apply) onClose();
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not save guest settings.'); }
    finally { lock.current = false; setSaving(false); }
  };
  const selected = profiles.find(profile => profile.id === draft.guest_radius_profile_id);
  const fieldClass = 'h-9 w-full rounded-none border border-border bg-surface-1 px-3 text-[12px] text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring';
  return <Dialog open onOpenChange={open => { if (!open) close(); }}><DialogContent className="flex max-h-[90dvh] w-[calc(100vw-2rem)] max-w-xl flex-col overflow-hidden rounded-none border-border bg-surface-0 p-0 [&>button]:hidden">
    <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border bg-surface-1 px-5 py-4"><div><DialogTitle className="text-sm font-semibold text-foreground">Guest access settings</DialogTitle><DialogDescription className="mt-1 text-[11px] text-muted-foreground">Defaults for captive-portal guest registration.</DialogDescription></div><Button type="button" size="icon" variant="ghost" aria-label="Close guest settings" disabled={saving} onClick={close} className="h-9 w-9"><Close size={16} /></Button></div>
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
      {error && <p role="alert" className="border border-destructive/30 bg-destructive/10 p-3 text-[12px] text-destructive">{error}</p>}
      <fieldset disabled={saving} className="space-y-5">
        <label className="flex items-center gap-2 text-[12px]"><input type="checkbox" checked={draft.enable_guest_access} onChange={event => change('enable_guest_access', event.target.checked)} />Allow guest access</label>
        <label className="block space-y-2 text-[11px] text-muted-foreground"><span>Default guest password</span><input aria-label="Default guest password" type="password" autoComplete="new-password" value={draft.guest_password} onChange={event => change('guest_password', event.target.value)} className={fieldClass} /></label>
        <label className="block space-y-2 text-[11px] text-muted-foreground"><span>Guest policy mode</span><select aria-label="Guest policy mode" value={draft.guest_policy_mode} onChange={event => change('guest_policy_mode', event.target.value as 'global' | 'per_nas')} className={fieldClass}><option value="global">Global</option><option value="per_nas">Per NAS</option></select></label>
        <p className="text-[11px] text-muted-foreground">{draft.guest_policy_mode === 'global' ? 'All NAS devices inherit the global guest profile.' : 'A NAS assignment takes precedence; the selected profile is the global fallback. Manage NAS assignments through the NAS API.'}</p>
        <label className="block space-y-2 text-[11px] text-muted-foreground"><span>{draft.guest_policy_mode === 'global' ? 'Global guest profile' : 'Fallback guest profile'}</span><select aria-label="Guest RADIUS profile" value={draft.guest_radius_profile_id ?? ''} onChange={event => change('guest_radius_profile_id', event.target.value ? Number(event.target.value) : null)} className={fieldClass}><option value="">No profile selected</option>{profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.name}</option>)}</select></label>
        {selected && <div className="space-y-1 border border-border bg-surface-1 p-3 text-[11px] text-muted-foreground"><p className="font-semibold text-foreground">Effective profile: {selected.name}</p><p>Bandwidth: {selected.bandwidth_profile ? `${(selected.bandwidth_profile.upload_limit_bps / 1_000_000).toFixed(2)} / ${(selected.bandwidth_profile.download_limit_bps / 1_000_000).toFixed(2)} Mbps (up / down)` : 'Not configured'}</p><p>Simultaneous use: {selected.simultaneous_use ?? 'Not configured'}</p><p>Session timeout: {selected.session_timeout != null ? `${selected.session_timeout} seconds` : 'Not configured'}</p></div>}
        <label className="flex items-center gap-2 text-[12px]"><input type="checkbox" checked={draft.enable_guest_cleanup} onChange={event => change('enable_guest_cleanup', event.target.checked)} />Auto-clean inactive guest accounts</label>
        <label className="block space-y-2 text-[11px] text-muted-foreground"><span>Guest retention (days)</span><input aria-label="Guest retention (days)" type="number" min={1} max={365} step={1} value={Number.isNaN(draft.guest_retention_days) ? '' : draft.guest_retention_days} onChange={event => change('guest_retention_days', event.target.value === '' ? NaN : Number(event.target.value))} className={fieldClass} /></label>
      </fieldset>
    </div>
    <div className="flex shrink-0 justify-end gap-2 border-t border-border bg-surface-1 px-5 py-3"><Button type="button" size="sm" variant="outline" disabled={saving} onClick={close}>Cancel</Button><Button type="button" size="sm" variant="outline" disabled={saving || !dirty} onClick={() => void save(true)}>Apply</Button><Button type="button" size="sm" isLoading={saving} disabled={!dirty} onClick={() => void save(false)}>Save changes</Button></div>
  </DialogContent></Dialog>;
}
