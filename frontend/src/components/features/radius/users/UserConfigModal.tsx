'use client';

import { useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Close, View, ViewOff } from '@/lib/icons/carbon';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import type { RadiusUser, RadiusProfile, RadiusAttribute } from '@/services/radius-api';
import { validateUserForm, type RegistryKind, type UserFormValues } from './user-registry.utils';

const fieldClass = 'h-9 w-full rounded-none border border-border bg-surface-1 px-3 text-[12px] text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60';
const limitKeys = ['bandwidth_limit_kbps', 'upload_limit_kbps', 'data_quota_mb', 'time_quota_hours'] as const;
const managedAttributes = new Set(['Mikrotik-Rate-Limit', 'Usage-Data-Monthly-Limit', 'Usage-Time-Monthly-Limit', 'Cleartext-Password', 'User-Password']);

export function UserConfigModal({ isOpen, onClose, editingUser, initialValues, profiles, profilesLoading = false, profilesError, onRetryProfiles, onSubmit, isSubmitting, kind = 'users' }: {
  isOpen: boolean; onClose: () => void; editingUser: RadiusUser | null; initialValues?: UserFormValues;
  profiles: RadiusProfile[]; onSubmit: (data: UserFormValues) => Promise<void>; isSubmitting: boolean; kind?: RegistryKind;
  profilesLoading?: boolean; profilesError?: string; onRetryProfiles?: () => void;
}) {
  const source = editingUser ?? initialValues;
  const [form, setForm] = useState(() => ({
    username: source?.username ?? '', password: initialValues?.password ?? '', full_name: source?.full_name ?? '',
    department: source?.department ?? '', comment: source?.comment ?? '', is_active: source?.is_active ?? true,
    groups: source?.groups ?? [], custom_attributes: source?.custom_attributes ?? [],
    bandwidth_limit_kbps: String(source?.bandwidth_limit_kbps ?? ''), upload_limit_kbps: String(source?.upload_limit_kbps ?? ''),
    data_quota_mb: String(source?.data_quota_mb ?? ''), time_quota_hours: String(source?.time_quota_hours ?? ''),
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState('account');
  const [showPassword, setShowPassword] = useState(false);
  const [group, setGroup] = useState('');
  const [attribute, setAttribute] = useState<RadiusAttribute>({ kind: 'reply', attribute: '', op: ':=', value: '' });
  const pending = useRef(false);
  const { confirmWarning } = useConfirmAction();
  const change = <K extends keyof typeof form>(key: K, value: typeof form[K]) => { setForm(previous => ({ ...previous, [key]: value })); setDirty(true); };
  const close = () => {
    if (isSubmitting || pending.current) return;
    if (dirty) confirmWarning('Discard unsaved changes?', 'Changes to this account have not been saved.', onClose, 'Discard');
    else onClose();
  };
  const submit = async (apply: boolean) => {
    if (isSubmitting || pending.current) return;
    const numeric = Object.fromEntries(limitKeys.map(key => [key, form[key] === '' ? 0 : Number(form[key])])) as Record<typeof limitKeys[number], number>;
    const values: UserFormValues = { ...form, ...numeric };
    const validation = validateUserForm(values, !!editingUser, kind);
    setErrors(validation);
    if (Object.keys(validation).length) { setError('Correct the highlighted fields before saving.'); setTab(validation.username || validation.password ? 'account' : 'limits'); return; }
    // Preserve original advanced rate strings on metadata-only edits.
    if (editingUser) {
      for (const key of limitKeys) if (numeric[key] === (editingUser[key] ?? 0)) delete values[key];
      if (values.bandwidth_limit_kbps != null || values.upload_limit_kbps != null) {
        values.bandwidth_limit_kbps = numeric.bandwidth_limit_kbps; values.upload_limit_kbps = numeric.upload_limit_kbps;
      }
    }
    pending.current = true; setError('');
    try { await onSubmit(values); setDirty(false); setForm(previous => ({ ...previous, password: '' })); if (!apply) onClose(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not save this account.'); }
    finally { pending.current = false; }
  };
  const title = editingUser ? `Edit account: ${editingUser.username}` : kind === 'guests' ? 'Create guest account' : 'Create RADIUS user';
  const tabs = [['account', 'Account & policies'], ['limits', 'Quotas & QoS'], ['attributes', 'RADIUS attributes']];
  const field = (label: string, key: 'username' | 'password' | 'full_name' | 'department') => <div className="block space-y-2 text-[11px] font-medium text-muted-foreground">
    <label htmlFor={`user-field-${key}`}>{label}</label><div className="relative"><input id={`user-field-${key}`} aria-label={label} aria-invalid={!!errors[key]} maxLength={key === 'username' ? 64 : key === 'password' ? 128 : 100}
      type={key === 'password' && !showPassword ? 'password' : 'text'} autoComplete={key === 'password' ? 'new-password' : 'off'}
      value={form[key]} disabled={isSubmitting || (key === 'username' && !!editingUser)} onChange={event => change(key, event.target.value)} className={`${fieldClass} ${key === 'password' ? 'pr-10' : ''}`} />
      {key === 'password' && <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(value => !value)} className="absolute right-0 top-0 flex h-9 w-9 items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{showPassword ? <ViewOff size={14} /> : <View size={14} />}</button>}
    </div>{errors[key] && <span className="block text-destructive">{errors[key]}</span>}</div>;
  return <Dialog open={isOpen} onOpenChange={open => { if (!open) close(); }}><DialogContent className="flex h-[min(640px,90dvh)] max-h-[90dvh] w-[calc(100vw-2rem)] max-w-4xl flex-col overflow-hidden rounded-none border-border bg-surface-0 p-0 [&>button]:hidden">
    <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border bg-surface-1 px-5 py-4"><div><DialogTitle className="text-sm font-semibold text-foreground">{title}</DialogTitle><DialogDescription className="mt-1 text-[11px] text-muted-foreground">Credentials, access groups, and per-account RADIUS policies.</DialogDescription></div>
      <Button type="button" size="icon" variant="ghost" aria-label="Close account editor" disabled={isSubmitting} onClick={close} className="h-9 w-9"><Close size={16} /></Button></div>
    <div role="tablist" aria-label="Account configuration" className="flex shrink-0 overflow-x-auto border-b border-border bg-surface-1 px-5">
      {tabs.map(([value, label], index) => <button key={value} type="button" role="tab" tabIndex={tab === value ? 0 : -1} aria-selected={tab === value} aria-controls={`user-config-${value}`} id={`user-config-tab-${value}`} onClick={() => setTab(value)}
        onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
          setTab(tabs[next][0]);
          event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
        }} className={`min-h-10 shrink-0 border-b-2 px-3 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${tab === value ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:bg-surface-highlight'}`}>{label}</button>)}
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto p-5">
      {error && <p role="alert" className="mb-4 border border-destructive/30 bg-destructive/10 p-3 text-[12px] text-destructive">{error}</p>}
      <fieldset disabled={isSubmitting} className="min-w-0">
        <div role="tabpanel" id={`user-config-${tab}`} aria-labelledby={`user-config-tab-${tab}`} className="space-y-5">
          {tab === 'account' && <>
            <div className="grid gap-4 sm:grid-cols-2">{field('Username', 'username')}{field(editingUser ? 'New password (optional)' : 'Password', 'password')}{field('Full name', 'full_name')}{field('Department', 'department')}</div>
            <label className="block space-y-2 text-[11px] font-medium text-muted-foreground"><span>Comment</span><textarea aria-label="Comment" maxLength={200} value={form.comment} onChange={event => change('comment', event.target.value)} className={`${fieldClass} h-20 resize-y py-2`} /></label>
            <div className="space-y-2"><label htmlFor="user-profile" className="text-[11px] font-medium text-muted-foreground">Access groups</label><div className="flex gap-2"><select id="user-profile" aria-label="Available access group" disabled={profilesLoading} value={group} onChange={event => setGroup(event.target.value)} className={fieldClass}><option value="">{profilesLoading ? 'Loading profiles…' : 'Select a RADIUS profile'}</option>{profiles.filter(profile => !form.groups.includes(profile.name)).map(profile => <option key={profile.id} value={profile.name}>{profile.name}</option>)}</select><Button type="button" size="sm" variant="outline" disabled={!group || profilesLoading} onClick={() => { change('groups', [...form.groups, group]); setGroup(''); }}>Assign</Button></div>
              {profilesError && <div role="status" className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground"><span>{profilesError}</span>{onRetryProfiles && <Button type="button" size="sm" variant="outline" onClick={onRetryProfiles}>Retry profiles</Button>}</div>}
              <div className="flex min-h-9 flex-wrap gap-2">{form.groups.length ? form.groups.map(name => <Button key={name} type="button" size="sm" variant="secondary" aria-label={`Remove group ${name}`} onClick={() => change('groups', form.groups.filter(value => value !== name))}>{name}<Close size={12} /></Button>) : <p className="text-[11px] text-muted-foreground">No explicit groups assigned.</p>}</div>
            </div>
            <label className="flex items-center gap-2 text-[12px] text-foreground-secondary"><input type="checkbox" checked={form.is_active} onChange={event => change('is_active', event.target.checked)} />Account enabled for authorization</label>
          </>}
          {tab === 'limits' && <><p className="text-[11px] text-muted-foreground">Blank or zero removes this account override. Access-group policies still apply.</p><div className="grid gap-4 sm:grid-cols-2">{limitKeys.map((key, index) => <label key={key} className="block space-y-2 text-[11px] font-medium text-muted-foreground"><span>{['Download limit (Kbps)', 'Upload limit (Kbps)', 'Data quota (MB/month)', 'Time quota (hours/month)'][index]}</span><input aria-label={['Download limit (Kbps)', 'Upload limit (Kbps)', 'Data quota (MB/month)', 'Time quota (hours/month)'][index]} type="number" min={0} step={1} value={form[key]} onChange={event => change(key, event.target.value)} className={fieldClass} />{errors[key] && <span className="block text-destructive">{errors[key]}</span>}</label>)}</div></>}
          {tab === 'attributes' && <><p className="text-[11px] text-muted-foreground">Bandwidth and quota attributes are managed through Quotas & QoS. Password rotation uses the Account tab.</p>
            <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-2 text-[11px] text-muted-foreground">Kind<select aria-label="Attribute kind" className={fieldClass} value={attribute.kind} onChange={event => setAttribute(value => ({ ...value, kind: event.target.value as 'check' | 'reply' }))}><option value="reply">Reply</option><option value="check">Check</option></select></label><label className="space-y-2 text-[11px] text-muted-foreground">Operator<select aria-label="Attribute operator" className={fieldClass} value={attribute.op} onChange={event => setAttribute(value => ({ ...value, op: event.target.value }))}>{[':=', '=', '+=', '==', '!=', '>', '>=', '<', '<=', '=~', '!~', '=*', '!*'].map(op => <option key={op}>{op}</option>)}</select></label>
              <label className="space-y-2 text-[11px] text-muted-foreground">Attribute<input aria-label="Attribute name" className={fieldClass} value={attribute.attribute} onChange={event => setAttribute(value => ({ ...value, attribute: event.target.value }))} /></label><label className="space-y-2 text-[11px] text-muted-foreground">Value<input aria-label="Attribute value" className={fieldClass} value={attribute.value} onChange={event => setAttribute(value => ({ ...value, value: event.target.value }))} /></label></div>
            <Button type="button" size="sm" variant="outline" disabled={!attribute.attribute.trim() || !attribute.value || managedAttributes.has(attribute.attribute.trim())} onClick={() => { change('custom_attributes', [...form.custom_attributes, { ...attribute, attribute: attribute.attribute.trim() }]); setAttribute(value => ({ ...value, attribute: '', value: '' })); }}>Add attribute</Button>
            <div className="space-y-2">{form.custom_attributes.map((item, index) => managedAttributes.has(item.attribute) ? null : <div key={`${item.kind}-${item.attribute}-${index}`} className="flex items-center justify-between gap-2 border border-border bg-surface-1 p-3 text-[11px]"><span className="min-w-0 break-all font-mono">{item.kind} · {item.attribute} {item.op} {item.is_sensitive ? '••••••••' : item.value}</span><Button type="button" size="icon" variant="ghost" aria-label={`Remove attribute ${item.attribute}`} onClick={() => change('custom_attributes', form.custom_attributes.filter((_, position) => position !== index))} className="h-8 w-8 shrink-0"><Close size={14} /></Button></div>)}</div>
          </>}
        </div>
      </fieldset>
    </div>
    <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-border bg-surface-1 px-5 py-3">
      <Button type="button" size="sm" variant="outline" disabled={isSubmitting} onClick={close}>Cancel</Button>
      {editingUser && <Button type="button" size="sm" variant="outline" disabled={isSubmitting || !dirty} onClick={() => void submit(true)}>Apply</Button>}
      <Button type="button" size="sm" disabled={isSubmitting || (!!editingUser && !dirty)} isLoading={isSubmitting} onClick={() => void submit(false)}>{editingUser ? 'Save changes' : 'Create account'}</Button>
    </div>
  </DialogContent></Dialog>;
}
