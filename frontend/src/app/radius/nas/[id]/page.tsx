"use client";

// [2026-05-18] engineer@sistem.id
// CHANGE : Converted standalone NAS detail page into a redirect to the URL-sync modal pattern
// REASON : Eliminates the [GAP] between two competing NAS detail implementations:
// (1) NasDetailModal (952 lines, multi-tab, rich) — the canonical active view
// (2) This page with NasMonitoringPanel (simpler, not linked from inventory) — now retired
// Direct URL access /radius/nas/{id} now redirects to /radius/nas?detail={id}
// so the full-featured NasDetailModal opens over the inventory list.
// IMPACT : Removes UI/UX inconsistency for operators who access NAS detail via direct URL or bookmark
// REF : NAS-DETAIL-URL-SYNC

import { useEffect } from "react";
import { useParams, useRouter } from "@/lib/next-compat";

export default function NasDetailRedirectPage() {
 const params = useParams();
 const router = useRouter();
 const id = params.id as string;

 useEffect(() => {
 // Redirect to the canonical URL-sync modal pattern, preserving the NAS id as query param
 router.replace(`/radius/nas?detail=${id}`);
 }, [id, router]);

 // Minimal loading state while redirect executes
 return (
 <div className="flex min-h-screen items-center justify-center bg-surface-0 text-foreground-secondary">
 <div className="flex flex-col items-center gap-3">
 <div className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-foreground" aria-hidden="true" />
 <span role="status" className="text-[11px] font-medium text-muted-foreground">Opening NAS inventory...</span>
 </div>
 </div>
 );
}
