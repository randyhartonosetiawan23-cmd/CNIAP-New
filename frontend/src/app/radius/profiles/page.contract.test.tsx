// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add the Profiles and QoS consistency contract for shared KPI and action affordances.
// REASON  : Live source audit found duplicated oversized KPI widgets, a non-responsive profile header, and inert controls.
// IMPACT  : Frontend presentation and regression coverage only; profile/QoS API and mutation behavior remain unchanged.
// REF     : RADIUS-PROFILES-QOS-UI-CONSISTENCY-2026-09-19

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const pageSource = readFileSync('src/app/radius/profiles/page.tsx', 'utf8');
const headerSource = readFileSync('src/components/features/radius/profiles/ProfileControlHeader.tsx', 'utf8');
const userGridSource = readFileSync('src/components/features/radius/users/UserObservabilityGrid.tsx', 'utf8');
const profileGridSource = readFileSync('src/components/features/radius/profiles/ProfileObservabilityGrid.tsx', 'utf8');
const qosGridSource = readFileSync('src/components/features/radius/profiles/BandwidthObservabilityGrid.tsx', 'utf8');
const qosTableSource = readFileSync('src/components/features/radius/qos/BandwidthProfileTable.tsx', 'utf8');

describe('Profiles and QoS visual contract', () => {
  it('uses the shared KPI widget instead of page-local copies', () => {
    for (const source of [userGridSource, profileGridSource, qosGridSource]) {
      expect(source).toContain("from '@/components/ui/TrendWidget'");
      expect(source).not.toContain('function TrendWidget');
    }
  });

  it('keeps the profile header responsive and keyboard-visible', () => {
    expect(headerSource).toContain('flex-wrap');
    expect(headerSource).toContain('bg-surface-1');
    expect(headerSource).toContain('border-border');
    expect(headerSource).toContain('focus-visible:ring-2');
  });

  it('links profile tabs to panels and supports roving keyboard navigation', () => {
    expect(headerSource).toContain('aria-controls={profilePanelIds.groups}');
    expect(headerSource).toContain('aria-controls={profilePanelIds.qos}');
    expect(headerSource).toContain("tabIndex={activeTab === 'groups' ? 0 : -1}");
    expect(headerSource).toContain("event.key === 'ArrowRight'");
    expect(pageSource).toContain('role="tabpanel"');
    expect(pageSource).toContain('aria-labelledby="profile-tab-groups"');
    expect(pageSource).toContain('aria-labelledby="profile-tab-qos"');
  });

  it('does not publish inert export or analytics actions', () => {
    expect(pageSource).not.toContain('onExport={() => {}}');
    expect(headerSource).not.toContain('onExport');
    expect(qosTableSource).not.toContain('Real-time analytics');
    expect(qosTableSource).not.toMatch(/onClick=\{\(\) => \{\}\}/);
  });
});
