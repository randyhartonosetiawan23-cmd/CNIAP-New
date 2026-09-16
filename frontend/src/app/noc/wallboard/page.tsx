'use client';

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove the obsolete wallboard rotation setting after placeholder views were retired.
// REASON  : The rotation control cycled through labels without rendering operational view content.
// IMPACT  : NOC wallboard page composition only.
// REF     : UI-AUDIT-ORPHAN-ROUTES-2026-09-16

/**
 * [NOC] WallBoard Page - Fullscreen Kiosk Mode
 * 
 * Optimized for wall displays in NOC
 */

import { NOCWallBoard } from '@/components/features/noc/NOCWallBoard';

export default function WallBoardPage() {
 return <NOCWallBoard refreshInterval={30} />;
}
