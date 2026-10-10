import { Button } from './Button';

export function RegistryQueryStatus({ name, failed, available, refreshing, onRetry }: { name: string; failed: boolean; available: boolean; refreshing: boolean; onRetry: () => void }) {
  if (!failed) return null;
  return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-b border-destructive/30 bg-destructive/10 px-4 py-3 text-[11px] text-foreground">
    <span>{name} could not be synchronized. {available ? 'The last successful snapshot remains visible.' : 'No successful snapshot is available.'}</span>
    <Button type="button" size="sm" variant="outline" disabled={refreshing} onClick={onRetry}>Retry {name.toLowerCase()}</Button>
  </div>;
}
