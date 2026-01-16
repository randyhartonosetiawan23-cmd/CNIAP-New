'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Hotspot Bandwidth Profiles
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Redirects to the main profiles page.
 * This file exists to support the /hotspot/profiles sidebar navigation.
 * 
 * @module pages/hotspot/profiles
 * @author CNIAP Team
 */

import { redirect } from 'next/navigation';

export default function HotspotProfilesPage() {
    redirect('/profiles');
}
