import { Dialog, DialogContent, DialogDescription, DialogTitle } from './Dialog';
import { Button } from './Button';

export function RegistryRecordDialog({ title, description = 'Read-only registry snapshot. Sensitive RADIUS attribute values are redacted.', record, onClose }: { title: string; description?: string; record: unknown; onClose: () => void }) {
  if (record == null) return null;
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}><DialogContent className="session-workspace flex max-h-[90dvh] w-[calc(100vw-2rem)] max-w-3xl flex-col overflow-hidden rounded-none border-border bg-surface-0 p-0 [&>button]:hidden">
    <div className="shrink-0 border-b border-border bg-surface-1 px-5 py-4"><DialogTitle className="text-sm font-semibold text-foreground">{title}</DialogTitle><DialogDescription className="mt-1 text-[11px] text-muted-foreground">{description}</DialogDescription></div>
    <div className="min-h-0 flex-1 overflow-y-auto p-5"><pre className="whitespace-pre-wrap break-all font-mono text-[11px] leading-relaxed text-foreground-secondary">{JSON.stringify(record, (key, value) => key === 'attributes' && Array.isArray(value) ? value.map(attribute => attribute.is_sensitive ? { ...attribute, value: '[Redacted]' } : attribute) : value, 2)}</pre></div>
    <div className="flex shrink-0 justify-end border-t border-border bg-surface-1 px-5 py-3"><Button type="button" size="sm" variant="outline" onClick={onClose}>Close</Button></div>
  </DialogContent></Dialog>;
}
