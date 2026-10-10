import { Button } from './Button';
import { Edit, Launch, TrashCan } from '@/lib/icons/carbon';

export function RegistryTableActions({ name, onInspect, onEdit, onDelete, busy = false }: { name: string; onInspect?: () => void; onEdit?: () => void; onDelete?: () => void; busy?: boolean }) {
  return <div className="flex items-center justify-center gap-0.5 opacity-70 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
    {onEdit && <Button type="button" variant="ghost" size="icon" disabled={busy} aria-label={`Edit ${name}`} title="Edit configuration" onClick={onEdit} className="h-8 w-8 shrink-0 text-muted-foreground"><Edit size={14} /></Button>}
    {onInspect && <Button type="button" variant="ghost" size="icon" aria-label={`Inspect ${name}`} title="Inspect loaded record" onClick={onInspect} className="h-8 w-8 shrink-0 text-muted-foreground"><Launch size={14} /></Button>}
    {onDelete && <Button type="button" variant="ghost" size="icon" disabled={busy} aria-label={`Delete ${name}`} title="Delete configuration" onClick={onDelete} className="h-8 w-8 shrink-0 text-muted-foreground hover:text-rose-400 focus-visible:text-rose-400"><TrashCan size={14} /></Button>}
  </div>;
}
