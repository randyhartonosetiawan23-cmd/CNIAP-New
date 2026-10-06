import React from 'react';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/Dialog';
import { Button, buttonVariants } from '@/components/ui/Button';
import { Close, Information } from '@/lib/icons/carbon';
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

export function SessionRecordDialog({ record, onClose }: SessionRecordDialogProps) {
  const { hasPermission } = useAuth();
  const descriptionId = React.useId();
  const canRadiusRead = hasPermission('radius:read');
  if (!record) return null;
  const view = evidence(record);
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent aria-describedby={descriptionId} className="session-workspace flex h-[100dvh] max-h-[100dvh] w-full max-w-none flex-col overflow-hidden rounded-none border border-border bg-surface-0 p-0 shadow-panel-soft [&>button]:hidden sm:my-6 sm:h-[min(720px,calc(100dvh-48px))] sm:w-[calc(100vw-32px)] lg:w-[860px]">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2"><Information size={16} className="shrink-0 text-muted-foreground" /><DialogTitle className="truncate text-base font-semibold text-foreground">{view.title}</DialogTitle></div>
        <DialogClose aria-label="Close session record" className="flex h-9 w-9 shrink-0 items-center justify-center text-muted-foreground hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Close size={15} /></DialogClose>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
        <div id={descriptionId} className="mb-4"><DialogDescription className="text-[11px] leading-relaxed text-muted-foreground">{view.description}</DialogDescription></div>
        <dl className="divide-y divide-border border border-border bg-surface-1 px-4">
          {view.rows.map(([name, value]) => <div key={name} className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-[160px_minmax(0,1fr)] sm:gap-4">
            <dt className="text-[11px] font-medium text-muted-foreground">{name}</dt>
            <dd className="min-w-0 whitespace-pre-wrap text-[11px] leading-relaxed text-foreground-secondary [overflow-wrap:anywhere]">{value == null || value === '' ? 'Not recorded' : value}</dd>
          </div>)}
        </dl>
      </div>
      <div className="flex min-h-[52px] shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2 sm:px-5">
        <span className="text-[10px] text-muted-foreground">Snapshot: {sessionTimestamp(record.observedAt ? new Date(record.observedAt) : null)}</span>
        <div className="flex flex-wrap items-center gap-2">
          {canRadiusRead && view.username && <a className={buttonVariants({ variant: 'outline', size: 'sm' })} href={sessionContextHref(`/radius/users/${encodeURIComponent(view.username)}`)}>User workspace</a>}
          {canRadiusRead && view.nasIp && <a className={buttonVariants({ variant: 'outline', size: 'sm' })} href={sessionContextHref(`/radius/nas?search=${encodeURIComponent(view.nasIp)}`)}>NAS registry</a>}
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Close</Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}
