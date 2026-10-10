import { RegistryPageHeader } from '@/components/ui/RegistryPageHeader';
import { Button } from '@/components/ui/Button';
import { Idea, Add, Time, Rocket } from '@/lib/icons/carbon';

export function PolicyControlHeader({ onAdd, onRefresh, onHistory, onDeploy, healthy, lastSync, refreshing, canWrite, disabled }: {
  onAdd: () => void; onRefresh: () => void; onHistory: () => void; onDeploy: () => void; healthy: boolean | null;
  lastSync: string; refreshing: boolean; canWrite: boolean; disabled: boolean;
}) {
  return <RegistryPageHeader title="Policy Engine" description="Rule registry and runtime synchronization" icon={<Idea size={16} />} healthy={healthy} lastSync={lastSync} refreshing={refreshing} onRefresh={onRefresh}>
    <Button type="button" size="sm" variant="outline" onClick={onHistory} aria-label="Deployment history" className="h-9 w-9 gap-1.5 px-0 text-[11px] sm:w-auto sm:px-4"><Time size={15} /><span className="hidden md:inline">History</span></Button>
    {canWrite && <><Button type="button" size="sm" variant="outline" disabled={disabled} onClick={onDeploy} aria-label="Synchronize policy engines" className="h-9 w-9 gap-1.5 px-0 text-[11px] sm:w-auto sm:px-4"><Rocket size={15} /><span className="hidden md:inline">Deploy</span></Button>
      <Button type="button" size="sm" disabled={disabled} onClick={onAdd} aria-label="Create policy rule" className="h-9 gap-2 whitespace-nowrap px-4 text-[11px]"><Add size={15} />Create rule</Button></>}
  </RegistryPageHeader>;
}
