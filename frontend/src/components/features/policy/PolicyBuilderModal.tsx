import { useRef, useState, type FormEvent } from 'react';
import { RegistryEditorDialog, registryFieldClass } from '@/components/ui/RegistryEditorDialog';
import type { PolicyRule, PolicyConditionGroup } from '@/services/policy-api';
import { ConditionGroupUI } from './ConditionGroupUI';
import { POLICY_SCOPES, POLICY_EFFECTS, parsePolicyActions, policySlug, rulePayload, validateRule } from './policy-workspace.utils';

export function PolicyBuilderModal({ isOpen, onClose, onSubmit, initialData, isEditing = false, isSubmitting }: { isOpen: boolean; onClose: () => void; onSubmit: (value: Partial<PolicyRule>) => Promise<void>; initialData?: Partial<PolicyRule> | null; isEditing?: boolean; isSubmitting: boolean }) {
  const [form, setForm] = useState<Partial<PolicyRule>>(() => ({ name: '', slug: '', description: '', scope: 'authorization', effect: 'permit', priority: 50, is_active: true, conditions: { operator: 'AND', rules: [] }, actions: [], valid_from: null, valid_until: null, tags: [], ...rulePayload(initialData ?? {}) }));
  const [actions, setActions] = useState(JSON.stringify(initialData?.actions ?? [], null, 2)), [tags, setTags] = useState((initialData?.tags ?? []).join(', '));
  const [dirty, setDirty] = useState(false), [slugEdited, setSlugEdited] = useState(!!initialData?.slug), [saving, setSaving] = useState(false), [error, setError] = useState(''); const lock = useRef(false);
  const change = <K extends keyof PolicyRule>(key: K, value: PolicyRule[K]) => { setForm(previous => ({ ...previous, [key]: value })); setDirty(true); };
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (lock.current || isSubmitting) return; setError('');
    let values: Partial<PolicyRule>;
    try { values = rulePayload({ ...form, actions: parsePolicyActions(actions), tags: tags.split(',').map(value => value.trim()).filter(Boolean) }); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Invalid action JSON.'); return; }
    const validation = validateRule(values); if (validation) { setError(validation); return; }
    lock.current = true; setSaving(true);
    try { await onSubmit(values); setDirty(false); onClose(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not save this rule.'); }
    finally { lock.current = false; setSaving(false); }
  };
  const initial = initialData ?? {};
  // Missing draft fields must use editor defaults, not undefined read projections.
  const scope = form.scope ?? initial.scope ?? 'authorization', effect = form.effect ?? initial.effect ?? 'permit';
  return <RegistryEditorDialog open={isOpen} title={isEditing ? `Edit policy rule: ${initialData?.name}` : 'Create policy rule'} description="Saving updates the registry and requests runtime cache/engine synchronization. Review the rule before saving." busy={isSubmitting || saving} dirty={dirty} error={error} onClose={onClose} onSubmit={event => void save(event)} submitLabel={isEditing ? 'Save rule' : 'Create rule'}>
    <div className="grid gap-4 sm:grid-cols-2"><label className="block space-y-2 text-[11px] text-muted-foreground"><span>Rule name</span><input aria-label="Rule name" maxLength={100} value={form.name ?? ''} onChange={event => { const name = event.target.value; setForm(previous => ({ ...previous, name, ...(!slugEdited ? { slug: policySlug(name) } : {}) })); setDirty(true); }} className={registryFieldClass} /></label><label className="block space-y-2 text-[11px] text-muted-foreground"><span>Slug</span><input aria-label="Slug" maxLength={100} value={form.slug ?? ''} onChange={event => { change('slug', event.target.value); setSlugEdited(true); }} className={registryFieldClass} placeholder="lowercase-rule-identifier" /></label>
      <label className="block space-y-2 text-[11px] text-muted-foreground"><span>Scope</span><select aria-label="Scope" value={scope} onChange={event => change('scope', event.target.value)} className={registryFieldClass}>{POLICY_SCOPES.map(value => <option key={value} value={value}>{value.replace('_', '-')}</option>)}</select></label><label className="block space-y-2 text-[11px] text-muted-foreground"><span>Effect</span><select aria-label="Effect" value={effect} onChange={event => change('effect', event.target.value)} className={registryFieldClass}>{POLICY_EFFECTS.map(value => <option key={value}>{value}</option>)}</select></label>
      <label className="block space-y-2 text-[11px] text-muted-foreground"><span>Priority</span><input aria-label="Priority" type="number" min={1} max={999} step={1} value={form.priority ?? 50} onChange={event => change('priority', Number(event.target.value))} className={registryFieldClass} /></label><label className="block space-y-2 text-[11px] text-muted-foreground"><span>Description</span><input aria-label="Description" maxLength={255} value={form.description ?? ''} onChange={event => change('description', event.target.value)} className={registryFieldClass} /></label>
    </div>
    <label className="flex items-center gap-2 text-[12px]"><input type="checkbox" checked={form.is_active ?? true} onChange={event => change('is_active', event.target.checked)} />Rule enabled</label>
    <section className="space-y-3"><h3 className="text-[12px] font-semibold text-foreground">Conditions</h3><ConditionGroupUI group={form.conditions ?? { operator: 'AND', rules: [] }} onChange={(value: PolicyConditionGroup) => change('conditions', value)} isRoot /></section>
    <label className="block space-y-2 text-[11px] text-muted-foreground"><span>Actions (JSON)</span><textarea aria-label="Actions (JSON)" value={actions} onChange={event => { setActions(event.target.value); setDirty(true); }} className={`${registryFieldClass} h-40 resize-y py-3 font-mono`} spellCheck={false} /><span className="block">Use supported action objects; existing actions are preserved unless edited.</span></label>
    <div className="grid gap-4 sm:grid-cols-2">{(['valid_from', 'valid_until'] as const).map((key, index) => <label key={key} className="block space-y-2 text-[11px] text-muted-foreground"><span>{index === 0 ? 'Valid from (ISO timestamp)' : 'Valid until (ISO timestamp)'}</span><input aria-label={index === 0 ? 'Valid from (ISO timestamp)' : 'Valid until (ISO timestamp)'} value={form[key] ?? ''} onChange={event => change(key, event.target.value || null)} className={registryFieldClass} placeholder="Optional · 2026-10-09T00:00:00Z" /></label>)}</div>
    <label className="block space-y-2 text-[11px] text-muted-foreground"><span>Tags</span><input aria-label="Tags" value={tags} onChange={event => { setTags(event.target.value); setDirty(true); }} className={registryFieldClass} placeholder="Comma-separated lowercase tags" /></label>
  </RegistryEditorDialog>;
}
