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
  nasname: '', shortname: '', type: 'mikrotik', ports: 0, server: null,
  community: 'public', snmp_version: 'v2c', snmp_port: 161,
  snmp_security_name: null, snmp_auth_protocol: null, snmp_auth_password: null,
  snmp_priv_protocol: null, snmp_priv_password: null, zabbix_host_id: null,
  is_monitored: true, is_enabled: true, description: '', comment: '', tags: [], aliases: [],
  extra_data: {}, site_id: null, rack_id: null, room_id: null, rack_position: null,
  rack_face: 'front', secret: '',
 };
}

function modal(initialData: NasCreate, options?: { isEditing?: boolean; onSubmit?: (data: NasCreate) => Promise<void> }) {
 return (
  <TooltipProvider>
   <ConfirmationProvider>
    <NasRegistrationModal
    isOpen
    onClose={vi.fn()}
     onSubmit={options?.onSubmit ?? vi.fn().mockResolvedValue(undefined)}
     initialData={initialData}
     isEditing={options?.isEditing ?? false}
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

  // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Require role changes to preserve explicitly selected service capabilities.
  // REASON  : Role is topology metadata; changing it silently removed RADIUS, DNS, and flow services.
  // IMPACT  : NAS create/edit decision safety and capability visibility.
  // REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20
  it('changes device role without rewriting service capabilities', () => {
    const initialData = makeInitialData();
    initialData.extra_data = {
      device_role: 'core_nas',
      capabilities: ['icmp', 'snmp', 'flow', 'radius', 'dns'],
    };
    render(modal(initialData));

    fireEvent.click(screen.getByRole('button', { name: /Access Point \(AP \/ Wireless\)/ }));

    expect(screen.getByRole('button', { name: /RADIUS AAA/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Flow Engine/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /DNS Tracker/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('requires new credentials when an existing NAS is moved from SNMPv2c to SNMPv3', () => {
    const initialData = makeInitialData();
    initialData.nasname = '10.200.0.42';
    initialData.shortname = 'Edge-42';
    render(modal(initialData, { isEditing: true }));

    const version = screen.getByRole('combobox', { name: 'SNMP Version' });
    version.focus();
    fireEvent.keyDown(version, { key: 'ArrowDown', code: 'ArrowDown' });
    fireEvent.click(screen.getByRole('option', { name: 'Version 3' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByText('Auth Password required')).toBeInTheDocument();
    expect(screen.getByText('Privacy Password required')).toBeInTheDocument();
  });

  // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Protect the backend ports-as-interface-count contract in the Add NAS workflow.
  // REASON  : The form mislabeled and submitted RADIUS UDP 1812 as a physical interface count.
  // IMPACT  : NAS registration payload semantics and service-toggle interaction coverage.
  // REF     : NAS-ENTERPRISE-UX-ACCURACY-2026-09-20
  it('does not collect the RADIUS UDP port as an interface count', async () => {
    const initialData = makeInitialData();
    initialData.nasname = '10.200.0.42';
    initialData.shortname = 'Edge-42';
    initialData.secret = 'strong-secret';
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(modal(initialData, { onSubmit }));

    expect(screen.queryByText('RADIUS Port')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add NAS registry' }));

    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ ports: 0 })));
  });

  it('toggles each service checkbox once when activated directly', () => {
    render(modal(makeInitialData()));

    const radius = screen.getByRole('checkbox', { name: /Enable RADIUS AAA Service/ });
    const snmp = screen.getByRole('checkbox', { name: /Enable SNMP Poller/ });
    fireEvent.click(radius);
    fireEvent.click(snmp);

    expect(radius).not.toBeChecked();
    expect(snmp).not.toBeChecked();
  });

  // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Require explicit associations between visible field labels, controls, and help affordances.
  // REASON  : Dense form labels and help icons were visually present but not reliably discoverable by keyboard or screen-reader users.
  // IMPACT  : NAS registration form accessibility and input navigation.
  // REF     : NAS-REGISTRATION-UI-POLISH-2026-09-20
  it('associates core field labels and exposes keyboard-accessible help controls', () => {
    render(modal(makeInitialData()));

    expect(screen.getByRole('combobox', { name: 'IP Resolution Strategy' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Static Address (IP / FQDN)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More information about IP Resolution Strategy' })).toBeInTheDocument();
  });

  // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Require explicit selected/enabled state announcements for topology and service cards.
  // REASON  : Subtle fills and small indicator dots made the screenshot state ambiguous at a glance.
  // IMPACT  : NAS role and capability selection confidence for visual, keyboard, and assistive-technology users.
  // REF     : NAS-REGISTRATION-UI-POLISH-2026-09-20
  it('makes topology and service selection state explicit', () => {
    const initialData = makeInitialData();
    initialData.is_monitored = false;
    initialData.extra_data = {
      device_role: 'core_nas',
      capabilities: ['icmp', 'radius'],
    };
    render(modal(initialData));

    expect(screen.getByText('2 of 5 service modules selected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Core Router / Gateway: Selected' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'RADIUS AAA: Selected' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Flow Engine: Not selected' })).toHaveAttribute('aria-pressed', 'false');
  });
});
