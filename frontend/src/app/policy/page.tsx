'use client';

import { useMemo, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { useOperationalAction, useOperationalQuery } from '@/hooks/useOperationalQuery';
import { policyApi, type PolicyRule } from '@/services/policy-api';
import { PolicyBuilderModal } from '@/components/features/policy/PolicyBuilderModal';
import { PolicyControlHeader } from '@/components/features/policy/PolicyControlHeader';
import { PolicyObservabilityGrid } from '@/components/features/policy/PolicyObservabilityGrid';
import { PolicyTable } from '@/components/features/policy/PolicyTable';
import { POLICY_LIST_LIMIT, POLICY_SCOPES, POLICY_EFFECTS, POLICY_TEMPLATES, EMPTY_POLICY_FILTERS, type PolicyFilters, filterPolicyRules, deploymentOutcome } from '@/components/features/policy/policy-workspace.utils';
import { SessionTableToolbar, SessionFilterSelect } from '@/components/features/radius/sessions/SessionTableToolbar';
import { RegistryQueryStatus } from '@/components/ui/RegistryQueryStatus';
import { RegistryRecordDialog } from '@/components/ui/RegistryRecordDialog';
import { RegistryEditorDialog } from '@/components/ui/RegistryEditorDialog';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

const readRules = (signal: AbortSignal) => policyApi.getRules(0, POLICY_LIST_LIMIT, signal);
const readStats = (signal: AbortSignal) => policyApi.getStats(signal);
const readHistory = (signal: AbortSignal) => policyApi.getHistory(20, signal);
const all = { value: 'all', label: 'All' };
const EMPTY_RULES: PolicyRule[] = [];

export default function PolicyPage() {
  const { user, loading, hasPermission } = useAuth();
  if (loading) return <p role="status" className="p-5 text-sm text-muted-foreground">Checking policy access…</p>;
  if (!hasPermission('policy:read')) return <p role="alert" className="p-5 text-sm text-muted-foreground">Policy read permission is required to view rules.</p>;
  return <PolicyWorkspace key={user?.public_id ?? user?.id} canWrite={hasPermission('policy:write')} />;
}

function PolicyWorkspace({ canWrite }: { canWrite: boolean }) {
  const { showSuccess, showError } = useToast(), { confirmDelete } = useConfirmAction();
  const [search, setSearch] = useState(''), [filters, setFilters] = useState<PolicyFilters>(EMPTY_POLICY_FILTERS), [filterOpen, setFilterOpen] = useState(false);
  const [editor, setEditor] = useState<{ record: Partial<PolicyRule> | null; mode: 'create' | 'edit' } | null>(null);
  const [inspection, setInspection] = useState<PolicyRule | null>(null), [historyOpen, setHistoryOpen] = useState(false), [deployOpen, setDeployOpen] = useState(false);
  const [deployError, setDeployError] = useState(''), [deploying, setDeploying] = useState(false), [deployMessage, setDeployMessage] = useState('');
  const deployLock = useRef(false);
  const ruleQuery = useOperationalQuery(['policy-rules'], 'policy:read', readRules);
  const statsQuery = useOperationalQuery(['policy-stats'], 'policy:read', readStats);
  const historyQuery = useOperationalQuery(['policy-history'], 'policy:read', readHistory, { enabled: historyOpen });
  const mutation = useOperationalAction('policy:write', ['policy-rules', 'policy-stats', 'policy-history']);
  const rules = ruleQuery.data ?? EMPTY_RULES;
  const matching = useMemo(() => filterPolicyRules(rules, search, filters), [rules, search, filters]);
  const busy = mutation.isPending || deploying;
  const healthy = ruleQuery.isError || statsQuery.isError ? false : ruleQuery.dataUpdatedAt && statsQuery.dataUpdatedAt ? true : null;
  const lastSync = ruleQuery.dataUpdatedAt ? new Date(ruleQuery.dataUpdatedAt).toLocaleTimeString('en-GB', { hour12: false }) : 'Never';
  const filterCount = Number(!!filters.scopes.length) + Number(!!filters.effects.length) + Number(filters.status != null);
  const refresh = () => { if (!busy) { void ruleQuery.refetch(); void statsQuery.refetch(); } };
  const save = async (value: Partial<PolicyRule>) => {
    if (!editor) throw new Error('Select a rule editor first.');
    const id = editor.record?.id;
    if (editor.mode === 'edit' && id == null) throw new Error('An existing rule ID is required for editing.');
    await mutation.mutateAsync(() => editor.mode === 'edit' ? policyApi.updateRule(id!, value) : policyApi.createRule(value));
    showSuccess('Rule saved', 'The registry was updated and runtime synchronization was requested.');
  };
  const remove = (record: PolicyRule) => {
    if (!canWrite || busy) return;
    confirmDelete(record.name, async () => {
      try { await mutation.mutateAsync(() => policyApi.deleteRule(record.id)); showSuccess('Rule removed', `${record.name} removed from the registry.`); }
      catch (failure) { showError('Delete failed', failure instanceof Error ? failure.message : 'The rule could not be removed.'); }
    }, 'Removing this rule updates the policy registry and requests runtime synchronization.');
  };
  const deploy = async () => {
    if (!canWrite || deployLock.current || busy) return;
    deployLock.current = true; setDeploying(true); setDeployError('');
    try {
      const result = await policyApi.deployRules(), outcome = deploymentOutcome(result);
      if (!outcome.success) { setDeployError(outcome.message); showError('Synchronization incomplete', outcome.message); }
      else { setDeployMessage(outcome.message); showSuccess('Synchronization requested', outcome.message); setDeployOpen(false); }
      void historyQuery.refetch(); void ruleQuery.refetch(); void statsQuery.refetch();
    } catch (failure) { setDeployError(failure instanceof Error ? failure.message : 'Could not request policy synchronization.'); }
    finally { deployLock.current = false; setDeploying(false); }
  };
  return <div className="session-workspace flex min-h-screen min-w-0 flex-col gap-0 overflow-hidden bg-surface-0 text-foreground">
    <PolicyControlHeader onAdd={() => setEditor({ mode: 'create', record: null })} onRefresh={refresh} onHistory={() => setHistoryOpen(true)} onDeploy={() => { setDeployError(''); setDeployOpen(true); }} healthy={healthy} lastSync={lastSync} refreshing={ruleQuery.isFetching || statsQuery.isFetching || busy} canWrite={canWrite} disabled={busy} />
    <main className="min-w-0 flex-1 bg-surface-0">
      <section className="border-b border-border bg-surface-0"><PolicyObservabilityGrid stats={statsQuery.data} loading={statsQuery.isLoading} /></section>
      <div className="min-w-0 bg-surface-0">
        <SessionTableToolbar title="Policy rules" summary={`${matching.length} matching · ${rules.length} loaded`} search={search} searchLabel="Search policy rules" placeholder="Search rule name, slug, description, or tags…" onSearch={setSearch} filterCount={filterCount} hasFilters={!!search || filterCount > 0} onReset={() => { setSearch(''); setFilters(EMPTY_POLICY_FILTERS); }} filterOpen={filterOpen} onFilterOpen={setFilterOpen} filterDescription="Filters apply to the loaded rule registry. Enabled is a configuration flag, not an enforcement acknowledgment." disabled={busy}>
          <SessionFilterSelect label="Execution scope" value={filters.scopes[0] ?? 'all'} onChange={value => setFilters(previous => ({ ...previous, scopes: value === 'all' ? [] : [value] }))} options={[all, ...POLICY_SCOPES.map(value => ({ value, label: value.replace('_', '-') }))]} />
          <SessionFilterSelect label="Rule effect" value={filters.effects[0] ?? 'all'} onChange={value => setFilters(previous => ({ ...previous, effects: value === 'all' ? [] : [value] }))} options={[all, ...POLICY_EFFECTS.map(value => ({ value, label: value }))]} />
          <SessionFilterSelect label="Rule status" value={filters.status ?? 'all'} onChange={value => setFilters(previous => ({ ...previous, status: value === 'all' ? null : value as 'enabled' | 'disabled' }))} options={[all, { value: 'enabled', label: 'Enabled' }, { value: 'disabled', label: 'Disabled' }]} />
        </SessionTableToolbar>
        <div className="flex min-h-[61px] flex-wrap items-center justify-between gap-3 border-y border-border bg-surface-1/70 px-4 py-2.5"><div className="flex items-center gap-3"><span className="text-xs font-semibold text-foreground-secondary">Registry scope</span><span className="border border-border bg-surface-highlight px-3 py-2 text-[11px] font-semibold">All execution scopes</span></div><span role="status" className="text-[10px] text-muted-foreground">{ruleQuery.isFetching ? 'Refreshing registry…' : `${rules.length} loaded${rules.length >= POLICY_LIST_LIMIT ? ' · list limit reached' : ''}`}</span></div>
        <RegistryQueryStatus name="Policy rules" failed={ruleQuery.isError} available={ruleQuery.data != null} refreshing={ruleQuery.isFetching} onRetry={() => void ruleQuery.refetch()} />
        <RegistryQueryStatus name="Policy statistics" failed={statsQuery.isError} available={statsQuery.data != null} refreshing={statsQuery.isFetching} onRetry={() => void statsQuery.refetch()} />
        <div className="mt-2"><PolicyTable data={matching} loading={ruleQuery.isLoading} onEdit={record => setEditor({ mode: 'edit', record })} onInspect={setInspection} onDelete={remove} canWrite={canWrite} busy={busy} /></div>
      </div>
      {deployMessage && <p role="status" className="mt-2 border border-border bg-surface-1 px-4 py-3 text-[11px] text-muted-foreground">{deployMessage}</p>}
      {canWrite && <section className="mt-2 border border-border bg-surface-0 p-4"><h2 className="text-sm font-semibold">Rule templates</h2><p className="mt-1 text-[11px] text-muted-foreground">Templates create editable drafts. Review conditions and actions before saving.</p><div className="mt-4 grid gap-3 lg:grid-cols-2">{POLICY_TEMPLATES.map(template => <div key={template.name} className="flex flex-wrap items-center justify-between gap-3 border border-border bg-surface-1 p-4"><div className="min-w-0 flex-1"><h3 className="text-[12px] font-semibold">{template.name}</h3><p className="mt-1 text-[11px] text-muted-foreground">{template.description}</p></div><Button type="button" size="sm" variant="outline" disabled={busy} aria-label={`Use ${template.name} template`} onClick={() => setEditor({ mode: 'create', record: template.values })}>Use template</Button></div>)}</div></section>}
    </main>
    {canWrite && editor && <PolicyBuilderModal key={editor.mode === 'edit' ? editor.record?.id : editor.record?.slug ?? 'new'} isOpen onClose={() => setEditor(null)} onSubmit={save} initialData={editor.record} isEditing={editor.mode === 'edit'} isSubmitting={busy} />}
    <RegistryRecordDialog record={inspection} onClose={() => setInspection(null)} title={inspection ? `Inspect ${inspection.name}` : 'Inspect rule'} />
    <Modal open={historyOpen} onOpenChange={setHistoryOpen} title="Deployment History" subtitle="Backend-reported publish records. These records do not acknowledge application by enforcement engines." size="lg"><div className="space-y-3 p-5">
      <RegistryQueryStatus name="Deployment history" failed={historyQuery.isError} available={historyQuery.data != null} refreshing={historyQuery.isFetching} onRetry={() => void historyQuery.refetch()} />
      {historyQuery.isLoading ? <p role="status" className="text-[12px] text-muted-foreground">Loading deployment history…</p> : historyQuery.data?.deployments.length === 0 ? <p className="text-[12px] text-muted-foreground">No deployment records found.</p> : historyQuery.data?.deployments.map(record => <div key={`${record.version}-${record.timestamp}`} className="border border-border bg-surface-1 p-3"><div className="flex flex-wrap justify-between gap-2"><strong className="text-[12px]">Version {record.version}</strong><span className="text-[11px] text-muted-foreground">{record.policies.length} rules</span></div><p className="mt-2 text-[10px] text-muted-foreground">{new Date(record.timestamp).toLocaleString()} · {record.deployed_by ?? 'system'}</p><p className="mt-1 text-[11px] text-muted-foreground">Reported status: {record.status} · {record.targets.join(', ')}</p>{record.error_message && <p className="mt-2 text-[11px] text-destructive">{record.error_message}</p>}</div>)}
    </div></Modal>
    {canWrite && deployOpen && <RegistryEditorDialog open title="Synchronize policy engines" description="Publish currently eligible rules to Rust and Go engines." busy={deploying} dirty={false} error={deployError} onClose={() => setDeployOpen(false)} onSubmit={event => { event.preventDefault(); void deploy(); }} submitLabel="Request synchronization"><p className="text-[12px] text-muted-foreground">The backend selects enabled, currently effective rules. Its response reports publishing, not proof that every engine or device has applied the rules.</p></RegistryEditorDialog>}
  </div>;
}
