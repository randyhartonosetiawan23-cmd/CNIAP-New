// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add the compact navigation spacing contract for expanded sidebar items.
// REASON  : Navigation rows reserved excessive icon and nested-menu spacing compared with the NAS reference shell.
// IMPACT  : Sidebar visual-contract coverage only; route matching, RBAC, and navigation behavior remain unchanged.
// REF     : UI-SIDEBAR-DENSITY-2026-09-18

import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { Terminal, DocumentView } from '@/lib/icons/carbon';
import { SidebarItem } from './SidebarItem';

describe('SidebarItem visual contract', () => {
  it('keeps icon slots and expanded child rows compact without removing hierarchy', () => {
    render(
      <MemoryRouter initialEntries={['/automation']}>
        <SidebarItem
          item={{
            name: 'Provisioning',
            icon: Terminal,
            path: '/automation',
            allowedRoles: ['admin'],
            children: [
              {
                name: 'ZTP Profiles',
                icon: DocumentView,
                path: '/automation/ztp',
                allowedRoles: ['admin'],
              },
            ],
          }}
          collapsed={false}
          pathname="/automation"
          searchParams={{ get: vi.fn(() => null) }}
          isMobile={false}
          onMobileNavigate={vi.fn()}
        />
      </MemoryRouter>,
    );

    const parent = screen.getByRole('button', { name: 'Provisioning' });
    const child = screen.getByRole('link', { name: 'ZTP Profiles' });

    expect(parent).toHaveClass('gap-1.5');
    expect(parent.querySelector('span.h-7.w-7')).not.toBeNull();
    expect(child).toHaveClass('gap-1.5');
    expect(child).toHaveClass('focus-visible:ring-ring');
    expect(child).not.toHaveClass('gap-2');
  });
});
