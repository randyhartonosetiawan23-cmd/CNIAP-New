import React from 'react';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/Dialog';
import { Button, buttonVariants } from '@/components/ui/Button';
import { Checkmark, Close, Copy, Information } from '@/lib/icons/carbon';
import { useAuth } from '@/context/AuthContext';
import { authOutcome, deviceType, deviceTypeLabels, sessionBytes, sessionContextHref, sessionDuration, sessionTimestamp, type SessionRecord } from './session-utils';

interface SessionRecordDialogProps {
  record: SessionRecord | null;
  onClose: () => void;
}

function evidence(record: SessionRecord): { title: string; description: string; rows: [string, React.ReactNode][]; username?: string | null; nasIp?: string | null } {
  switch (record.kind) {
    case 'active': {
      const data = record.data;
      return { title: `Active session: ${data.username}`, description: 'An accounting snapshot. CoA request delivery and the final NAS outcome are separate evidence.', username: data.username, nasIp: data.nas_ip_address,
        rows: [['Username', data.username], ['Session ID', data.acct_session_id], ['NAS', data.nas_ip_address], ['Framed IP', data.framed_ip_address],
          ['Started', sessionTimestamp(data.acct_start_time)], ['Duration', sessionDuration(data.duration_seconds)], ['Download', sessionBytes(data.acct_output_octets)],
          ['Upload', sessionBytes(data.acct_input_octets)], ['MAC', data.mac_address], ['Hostname', data.hostname], ['Vendor', data.vendor], ['OS', data.os]] };
    }
    case 'history': {
      const data = record.data;
      return { title: `Accounting record #${data.id}`, description: 'Stored accounting evidence. An open record does not alone confirm that the client is still connected.', username: data.username, nasIp: data.nasipaddress,
        rows: [['Username', data.username], ['Session ID', data.acctsessionid], ['Record state', data.acctstoptime ? 'Closed' : 'Open accounting record'], ['NAS', data.nasipaddress],
          ['Framed IP', data.framedipaddress], ['Started', sessionTimestamp(data.acctstarttime)], ['Stopped', sessionTimestamp(data.acctstoptime)],
          ['Duration', sessionDuration(data.acctsessiontime)], ['Download', sessionBytes(data.acctoutputoctets)], ['Upload', sessionBytes(data.acctinputoctets)],
          ['Termination cause', data.acctterminatecause], ['Calling station', data.callingstationid]] };
    }
    case 'auth': {
      const data = record.data;
      return { title: `Authentication event #${data.id}`, description: 'Recorded authentication outcome and reply. Challenges and unknown replies are not counted as rejections.', username: data.username,
        rows: [['Username', data.username], ['Outcome', authOutcome(data)], ['RADIUS category', data.reply_category], ['Timestamp', sessionTimestamp(data.authdate)], ['Recorded reply', data.reply]] };
    }
    case 'device': {
      const data = record.data;
      return { title: `Hotspot device: ${data.hostname || data.mac_address}`, description: 'Device registration and authorization posture. Allowed access is not proof of current connectivity.', username: data.identity_username,
        rows: [['MAC', data.mac_address], ['Hostname', data.hostname], ['Device type', deviceTypeLabels[deviceType(data.device_type)]], ['Vendor', data.vendor],
          ['Identity', data.identity_username], ['Authorization', data.is_blocked ? 'Blocked' : 'Allowed'], ['Last recorded IP', data.last_nas_ip],
          ['Last seen', sessionTimestamp(data.last_seen)], ['OS', data.os?.family], ['Randomized MAC', data.is_randomized == null ? null : data.is_randomized ? 'Yes' : 'No']] };
    }
    case 'coa': {
      const data = record.data;
      const attributes = Object.entries(data.attributes || {}).map(([name, value]) => (
        <div key={name} className="flex flex-wrap justify-between gap-2 border-b border-border py-1 last:border-0">
          <span>{name}</span><span className="font-mono [overflow-wrap:anywhere]">{/secret|password|token|key/i.test(name) ? 'Masked' : typeof value === 'object' ? JSON.stringify(value) : String(value)}</span>
        </div>
      ));
      return { title: 'CoA request detail', description: 'Request lifecycle recorded by the engine. Pending or sent requests do not imply a successful NAS action.', username: data.username, nasIp: data.nas_ip,
        rows: [['Request ID', data.request_id], ['Request type', data.request_type?.replace(/_/g, ' ')], ['Status', data.status], ['Username', data.username], ['NAS', data.nas_ip],
          ['Actor', data.created_by], ['Created', sessionTimestamp(data.created_at)], ['Updated', sessionTimestamp(data.updated_at)],
          ['Latency', typeof data.latency_ms === 'number' && Number.isFinite(data.latency_ms) ? `${data.latency_ms.toFixed(0)} ms` : null],
          ['Engine error', data.error_message], ['Attributes', attributes.length ? <div className="w-full">{attributes}</div> : null]] };
    }
  }
}

function evidenceSections(record: SessionRecord, rows: [string, React.ReactNode][]) {
  const definitions: { title: string; names: string[]; wide?: boolean }[] = record.kind === 'coa' ? [
    { title: 'Request target', names: ['Request ID', 'Request type', 'Username', 'NAS'] },
    { title: 'Request lifecycle', names: ['Status', 'Actor', 'Created', 'Updated', 'Latency', 'Engine error'] },
    { title: 'Recorded attributes', names: ['Attributes'], wide: true },
  ] : record.kind === 'device' ? [
    { title: 'Hardware identity', names: ['MAC', 'Hostname', 'Device type', 'Vendor', 'OS', 'Randomized MAC'] },
    { title: 'Authorization evidence', names: ['Identity', 'Authorization', 'Last recorded IP', 'Last seen'] },
  ] : record.kind === 'auth' ? [
    { title: 'Authentication event', names: ['Username', 'Timestamp', 'Outcome'] },
    { title: 'Recorded RADIUS reply', names: ['RADIUS category', 'Recorded reply'] },
  ] : [
    { title: 'Identity & network', names: ['Username', 'Session ID', 'NAS', 'Framed IP', 'MAC', 'Calling station'] },
    { title: 'Accounting evidence', names: ['Record state', 'Started', 'Stopped', 'Duration', 'Download', 'Upload', 'Termination cause'] },
    { title: 'Hardware context', names: ['Hostname', 'Vendor', 'OS'], wide: true },
  ];
  return definitions.map((section) => ({ ...section, rows: rows.filter(([name]) => section.names.includes(name)) })).filter((section) => section.rows.length > 0);
}

function EvidenceRow({ name, value }: { name: string; value: React.ReactNode }) {
  const [copyState, setCopyState] = React.useState<'idle' | 'copied' | 'failed'>('idle');
  React.useEffect(() => { if (copyState === 'idle') return; const timer = window.setTimeout(() => setCopyState('idle'), 2000); return () => window.clearTimeout(timer); }, [copyState]);
  const canCopy = typeof value === 'string' && !!value && ['Username', 'Identity', 'Session ID', 'Request ID', 'NAS', 'Framed IP', 'MAC', 'Calling station', 'Last recorded IP'].includes(name);
  return <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-[132px_minmax(0,1fr)] sm:gap-4">
    <dt className="text-[11px] font-medium text-muted-foreground">{name}</dt>
    <dd className="flex min-w-0 items-start justify-between gap-2 text-[11px] leading-relaxed text-foreground-secondary">
      <div className="min-w-0"><span className="whitespace-pre-wrap [overflow-wrap:anywhere]">{value == null || value === '' ? 'Not recorded' : value}</span>
        {copyState !== 'idle' && <span role="status" className={`mt-1 block text-[10px] ${copyState === 'copied' ? 'text-emerald-400' : 'text-rose-400'}`}>{copyState === 'copied' ? `${name} copied` : `Could not copy ${name}`}</span>}
      </div>
      {canCopy && <button type="button" aria-label={`Copy ${name}`} title={copyState === 'copied' ? 'Copied' : `Copy ${name}`} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-none text-muted-foreground transition-colors hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={async () => { try { if (!navigator.clipboard) throw new Error('Clipboard unavailable'); await navigator.clipboard.writeText(String(value)); setCopyState('copied'); } catch { setCopyState('failed'); } }}>
        {copyState === 'copied' ? <Checkmark size={14} className="text-emerald-400" /> : <Copy size={14} />}
      </button>}
    </dd>
  </div>;
}

export function SessionRecordDialog({ record, onClose }: SessionRecordDialogProps) {
  const { hasPermission } = useAuth();
  const descriptionId = React.useId();
  const canRadiusRead = hasPermission('radius:read');
  if (!record) return null;
  const view = evidence(record);
  const sections = evidenceSections(record, view.rows);
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent aria-describedby={descriptionId} className="session-workspace mx-auto flex h-[100dvh] max-h-[100dvh] w-full max-w-none flex-col overflow-hidden rounded-none border border-border bg-surface-0 p-0 shadow-panel-soft [&>button]:hidden sm:my-6 sm:h-auto sm:max-h-[calc(100dvh-48px)] sm:w-[calc(100vw-32px)] xl:max-h-[min(820px,calc(100dvh-48px))] xl:w-[1120px]">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-border bg-surface-1 text-muted-foreground"><Information size={14} /></span><DialogTitle title={view.title} className="truncate text-[16px] font-semibold tracking-tight text-foreground">{view.title}</DialogTitle></div>
        <DialogClose aria-label="Close session record" className="flex h-9 w-9 shrink-0 items-center justify-center text-muted-foreground hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Close size={15} /></DialogClose>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
        <div id={descriptionId} className="mb-4 border-b border-border pb-3"><DialogDescription className="text-[11px] leading-relaxed text-muted-foreground">{view.description}</DialogDescription></div>
        <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 sm:gap-4">
          {sections.map((section) => <section key={section.title} className={`min-w-0 border border-border bg-surface-1 p-3 sm:p-4 ${section.wide ? 'sm:col-span-2' : ''}`}>
            <h2 className="border-b border-border pb-3 text-[13px] font-semibold text-foreground">{section.title}</h2>
            {section.title === 'Hardware context' && section.rows.every(([, value]) => value == null || value === '') ? <p className="pt-3 text-[11px] text-muted-foreground">Hostname, vendor, and OS were not recorded in this snapshot.</p> :
              <dl className="divide-y divide-border">{section.rows.map(([name, value]) => <EvidenceRow key={name} name={name} value={value} />)}</dl>}
          </section>)}
        </div>
      </div>
      <div className="flex min-h-[52px] shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2 sm:px-5">
        <span className="font-mono text-[10px] tabular-nums text-muted-foreground">Snapshot: {sessionTimestamp(record.observedAt ? new Date(record.observedAt) : null)}</span>
        <div className="flex flex-wrap items-center gap-2">
          {canRadiusRead && view.username && <a className={buttonVariants({ variant: 'outline', size: 'sm' })} href={sessionContextHref(`/radius/users/${encodeURIComponent(view.username)}`)}>User workspace</a>}
          {canRadiusRead && view.nasIp && <a className={buttonVariants({ variant: 'outline', size: 'sm' })} href={sessionContextHref(`/radius/nas?search=${encodeURIComponent(view.nasIp)}`)}>NAS registry</a>}
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Close</Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}
