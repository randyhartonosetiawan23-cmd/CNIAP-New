import { useEffect, useId, useRef, useState } from 'react';
import { registryFieldClass } from '@/components/ui/RegistryEditorDialog';
import type { PolicyConditionRule } from '@/services/policy-api';
import { POLICY_OPERATORS } from './policy-workspace.utils';

export function ConditionRuleUI({ rule, onChange }: { rule: PolicyConditionRule; onChange: (value: PolicyConditionRule) => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [json, setJson] = useState(typeof rule.value !== 'string');
  const [draft, setDraft] = useState(typeof rule.value === 'string' ? rule.value : JSON.stringify(rule.value));
  const [error, setError] = useState('');
  useEffect(() => {
    // A controlled condition may be replaced after a sibling is removed.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraft(json ? JSON.stringify(rule.value) : String(rule.value));
    setError(''); input.current?.setCustomValidity('');
  }, [rule.value, json]);
  return <div className="grid min-w-0 gap-3 border border-border bg-surface-0 p-3 sm:grid-cols-2">
    <label className="block space-y-2 text-[11px] text-muted-foreground"><span>Context field</span><input aria-label="Context field" list={id} value={rule.field} onChange={event => onChange({ ...rule, field: event.target.value })} className={registryFieldClass} /><datalist id={id}>{['User-Name', 'Calling-Station-Id', 'NAS-IP-Address', 'Service-Type', 'Profile-Auto-Disconnect-Oldest', 'Profile-Dynamic-Bandwidth-Split', 'Profile-Simultaneous-Use', 'Session-Count'].map(value => <option key={value} value={value} />)}</datalist></label>
    <label className="block space-y-2 text-[11px] text-muted-foreground"><span>Comparison</span><select aria-label="Comparison" value={rule.operator} onChange={event => onChange({ ...rule, operator: event.target.value })} className={registryFieldClass}>{POLICY_OPERATORS.map(value => <option key={value}>{value}</option>)}</select></label>
    <label className="block space-y-2 text-[11px] text-muted-foreground"><span>{json ? 'Value (JSON)' : 'Value'}</span><input ref={input} aria-label={json ? 'Value (JSON)' : 'Value'} value={draft ?? ''} onChange={event => {
      const value = event.target.value; setDraft(value);
      if (!json) { setError(''); event.target.setCustomValidity(''); onChange({ ...rule, value }); return; }
      try { const parsed: unknown = JSON.parse(value); setError(''); event.target.setCustomValidity(''); onChange({ ...rule, value: parsed }); }
      catch { setError('Enter valid JSON for a number, boolean, array, or object.'); event.target.setCustomValidity('Enter valid JSON.'); }
    }} className={registryFieldClass} />{error && <span role="alert" className="block text-destructive">{error}</span>}</label>
    <label className="flex items-center gap-2 self-end pb-2 text-[11px] text-muted-foreground"><input type="checkbox" checked={json} onChange={event => { setJson(event.target.checked); setError(''); setDraft(event.target.checked ? JSON.stringify(rule.value) : String(rule.value)); }} />Edit a typed JSON value</label>
  </div>;
}
