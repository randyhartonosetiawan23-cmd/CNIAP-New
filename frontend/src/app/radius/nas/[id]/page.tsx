"use client";

// [2026-05-18] engineer@sistem.id
// CHANGE  : Converted standalone NAS detail page into a redirect to the URL-sync modal pattern
// REASON  : Eliminates the [GAP] between two competing NAS detail implementations:
//           (1) NasDetailModal (952 lines, multi-tab, rich) — the canonical active view
//           (2) This page with NasMonitoringPanel (simpler, not linked from inventory) — now retired
//           Direct URL access /radius/nas/{id} now redirects to /radius/nas?detail={id}
//           so the full-featured NasDetailModal opens over the inventory list.
// IMPACT  : Removes UI/UX inconsistency for operators who access NAS detail via direct URL or bookmark
// REF     : NAS-DETAIL-URL-SYNC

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
        <div className="min-h-screen bg-[#0c0c0e] flex items-center justify-center">
            <div className="flex flex-col items-center gap-3">
                <div className="w-6 h-6 rounded-full border-2 border-zinc-700 border-t-zinc-400 animate-spin" />
                <span className="text-[11px] font-mono text-zinc-500 tracking-wider">Redirecting to NAS Inventory...</span>
            </div>
        </div>
    );
}
