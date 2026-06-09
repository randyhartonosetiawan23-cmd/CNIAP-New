'use client';

/**
 * [NOC] WallBoard Page - Fullscreen Kiosk Mode
 * 
 * Optimized for wall displays in NOC
 */

import { NOCWallBoard } from '@/components/features/noc/NOCWallBoard';

export default function WallBoardPage() {
    return <NOCWallBoard refreshInterval={30} rotationInterval={60} />;
}
