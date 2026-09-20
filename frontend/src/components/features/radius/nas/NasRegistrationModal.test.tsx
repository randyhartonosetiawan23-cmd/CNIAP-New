// [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for preserving dirty Add NAS form state across parent rerenders.
// REASON  : A new initialData object on every realtime page render reset operator input without warning.
// IMPACT  : NAS registration form lifecycle and data-loss prevention.
// REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmationProvider } from '@/context/ConfirmationContext';
import { TooltipProvider } from '@/components/ui/Tooltip';
import type { NasCreate } from '@/types';
import { NasRegistrationModal } from './NasRegistrationModal';

function makeInitialData(): NasCreate {
 return {
  nasname: '', shortname: '', type: 'mikrotik', ports: 1812, server: null,
  community: 'public', snmp_version: 'v2c', snmp_port: 161,
  snmp_security_name: null, snmp_auth_protocol: null, snmp_auth_password: null,
  snmp_priv_protocol: null, snmp_priv_password: null, zabbix_host_id: null,
  is_monitored: true, is_enabled: true, description: '', comment: '', tags: [], aliases: [],
  extra_data: {}, site_id: null, rack_id: null, room_id: null, rack_position: null,
  rack_face: 'front', secret: '',
 };
}

function modal(initialData: NasCreate) {
 return (
  <TooltipProvider>
   <ConfirmationProvider>
    <NasRegistrationModal
    isOpen
    onClose={vi.fn()}
    onSubmit={vi.fn().mockResolvedValue(undefined)}
    initialData={initialData}
    isEditing={false}
    sites={[]}
    racks={[]}
    rooms={[]}
    nasList={[]}
    isSubmitting={false}
    />
   </ConfirmationProvider>
  </TooltipProvider>
 );
}

describe('NasRegistrationModal form lifecycle', () => {
 // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Cover semantic tab state and keyboard navigation in the NAS editor.
 // REASON  : Visual-only tab buttons did not expose selection or support arrow-key navigation.
 // IMPACT  : NAS create/edit modal accessibility contract.
 // REF     : NAS-UI-POLISH-2026-09-20
 it('exposes tabs and moves selection with the arrow keys', () => {
  render(modal(makeInitialData()));

  const servicesTab = screen.getByRole('tab', { name: 'Services & Telemetry' });
  const deploymentTab = screen.getByRole('tab', { name: 'Deployment Info' });
  expect(servicesTab).toHaveAttribute('aria-selected', 'true');
  expect(deploymentTab).toHaveAttribute('aria-selected', 'false');

  servicesTab.focus();
  fireEvent.keyDown(servicesTab, { key: 'ArrowRight' });

  expect(deploymentTab).toHaveFocus();
  expect(deploymentTab).toHaveAttribute('aria-selected', 'true');
 });

 it('preserves operator input when an equivalent create form rerenders', () => {
  const { rerender } = render(modal(makeInitialData()));
  const address = screen.getByPlaceholderText(/10\.10\.10\.254/);
  fireEvent.change(address, { target: { value: '10.200.0.42' } });
  expect(address).toHaveValue('10.200.0.42');

  rerender(modal(makeInitialData()));

  expect(screen.getByPlaceholderText(/10\.10\.10\.254/)).toHaveValue('10.200.0.42');
 });
});
