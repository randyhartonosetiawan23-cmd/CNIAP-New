'use client';

import { Navigate } from 'react-router';
import { useParams } from '@/lib/next-compat';
import { Button } from '@/components/ui/Button';
import { useRouter } from '@/lib/next-compat';

export default function NasDetailRedirectPage() {
  const { id = '' } = useParams(); const router = useRouter();
  if (!/^\d+$/.test(id) || Number(id) < 1 || !Number.isSafeInteger(Number(id))) return <div role="alert" className="space-y-3 border border-border bg-surface-1 p-5 text-[12px] text-muted-foreground"><p>A valid NAS identifier is required to open device details.</p><Button type="button" size="sm" variant="outline" onClick={() => router.push('/radius/nas')}>NAS inventory</Button></div>;
  return <Navigate to={`/radius/nas?detail=${encodeURIComponent(id)}`} replace />;
}
