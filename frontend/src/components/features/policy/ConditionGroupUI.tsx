import { Button } from '@/components/ui/Button';
import { Close } from '@/lib/icons/carbon';
import type { PolicyConditionGroup, PolicyConditionRule } from '@/services/policy-api';
import { ConditionRuleUI } from './ConditionRuleUI';

export function ConditionGroupUI({ group, onChange, isRoot = false }: { group: PolicyConditionGroup; onChange: (value: PolicyConditionGroup) => void; isRoot?: boolean }) {
  const update = (index: number, value: PolicyConditionGroup | PolicyConditionRule) => onChange({ ...group, rules: group.rules.map((item, position) => position === index ? value : item) });
  return <div className={`min-w-0 space-y-3 border border-border bg-surface-1 p-3 ${isRoot ? '' : 'ml-2 sm:ml-4'}`}>
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><span className="text-[11px] text-muted-foreground">Match</span><div className="flex border border-border bg-surface-0 p-0.5">{(['AND', 'OR'] as const).map(value => <Button key={value} type="button" size="sm" variant={group.operator === value ? 'secondary' : 'ghost'} aria-pressed={group.operator === value} onClick={() => onChange({ ...group, operator: value })}>{value}</Button>)}</div></div>
      <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" onClick={() => onChange({ ...group, rules: [...group.rules, { field: 'User-Name', operator: 'eq', value: '' }] })}>Add condition</Button><Button type="button" size="sm" variant="outline" onClick={() => onChange({ ...group, rules: [...group.rules, { operator: 'AND', rules: [] }] })}>Add group</Button></div>
    </div>
    <p className="text-[10px] text-muted-foreground">{group.operator === 'AND' ? 'All conditions must match.' : 'At least one condition must match.'}</p>
    {!group.rules.length && <p className="border border-dashed border-border p-3 text-[11px] text-muted-foreground">No conditions configured in this group.</p>}
    {group.rules.map((item, index) => <div key={index} className="flex min-w-0 items-start gap-2"><div className="min-w-0 flex-1">{'rules' in item ? <ConditionGroupUI group={item} onChange={value => update(index, value)} /> : <ConditionRuleUI rule={item} onChange={value => update(index, value)} />}</div><Button type="button" size="icon" variant="ghost" aria-label={`Remove condition ${index + 1}`} onClick={() => onChange({ ...group, rules: group.rules.filter((_, position) => position !== index) })} className="h-9 w-9 shrink-0 text-muted-foreground hover:text-rose-400"><Close size={14} /></Button></div>)}
  </div>;
}
