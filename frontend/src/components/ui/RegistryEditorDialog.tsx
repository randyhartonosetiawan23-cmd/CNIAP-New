import type { FormEvent, ReactNode } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './Dialog';
import { Button } from './Button';
import { Close } from '@/lib/icons/carbon';
import { useConfirmAction } from '@/hooks/useConfirmAction';

export function RegistryEditorDialog({ open, title, description, busy, dirty, onClose, onSubmit, submitLabel, children, navigation, error }: {
  open: boolean; title: string; description: string; busy: boolean; dirty: boolean; onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void; submitLabel: string; children: ReactNode; navigation?: ReactNode; error?: string;
}) {
  const { confirmWarning } = useConfirmAction();
  const close = () => {
    if (busy) return;
    if (dirty) confirmWarning('Discard unsaved changes?', 'Changes in this editor have not been saved.', onClose, 'Discard'); else onClose();
  };
  return <Dialog open={open} onOpenChange={value => { if (!value) close(); }}><DialogContent className="session-workspace flex h-[min(680px,90dvh)] max-h-[90dvh] w-[calc(100vw-2rem)] max-w-4xl flex-col overflow-hidden rounded-none border-border bg-surface-0 p-0 [&>button]:hidden">
    <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border bg-surface-1 px-5 py-4"><div className="min-w-0"><DialogTitle className="text-sm font-semibold text-foreground">{title}</DialogTitle><DialogDescription className="mt-1 text-[11px] text-muted-foreground">{description}</DialogDescription></div><Button type="button" size="icon" variant="ghost" aria-label="Close editor" disabled={busy} onClick={close} className="h-9 w-9 shrink-0"><Close size={16} /></Button></div>
      {navigation}
      <div className="min-h-0 flex-1 overflow-y-auto p-5">{error && <p role="alert" className="mb-4 border border-destructive/30 bg-destructive/10 p-3 text-[12px] text-destructive">{error}</p>}<fieldset disabled={busy} className="min-w-0 space-y-5">{children}</fieldset></div>
      <div className="flex shrink-0 justify-end gap-2 border-t border-border bg-surface-1 px-5 py-3"><Button type="button" size="sm" variant="outline" disabled={busy} onClick={close}>Cancel</Button><Button type="submit" size="sm" isLoading={busy}>{submitLabel}</Button></div>
    </form>
  </DialogContent></Dialog>;
}

export const registryFieldClass = 'h-9 w-full rounded-none border border-border bg-surface-1 px-3 text-[12px] text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60';
