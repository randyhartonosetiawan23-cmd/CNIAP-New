// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Extend neutral action coverage to the NAS workspace controls.
// REASON  : NAS route-local controls were the active regression surface after the shared token migration.
// IMPACT  : Frontend visual-contract coverage only; route behavior and service calls remain unchanged.
// REF     : UI-UX-NAS-BASELINE-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for neutral primary action treatments across shared and high-impact routes.
// REASON  : Primary actions were independently styled with blue/cyan gradients, glow, rounded corners, and scale transforms.
// IMPACT  : Frontend visual-contract coverage only; route behavior and service calls remain unchanged.
// REF     : UI-ACTION-TOKEN-2026-09-17

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = (path: string) => readFileSync(path, 'utf8');

describe('primary action visual contract', () => {
  it('keeps the shared default action on the neutral action token', () => {
    expect(source('src/components/ui/Button.tsx')).toContain(
      'bg-action-primary text-action-primary-foreground hover:bg-action-primary/90',
    );
  });

  it('only uses defined action tokens for NAS primary hover colors', () => {
    const theme = source('src/app/globals.css');
    for (const path of [
      'src/components/features/radius/nas/NasTable.tsx',
      'src/components/features/radius/nas/NasDnsForensics.tsx',
    ]) {
      const tokens = source(path).matchAll(/hover:bg-(action-[\w-]+)/g);
      for (const [, token] of tokens) {
        expect(theme, `${path} references an undefined hover color: ${token}`).toContain(`--color-${token}:`);
      }
    }
  });

  it.each([
    {
      path: 'src/app/assets/page.tsx',
      legacy: ['from-blue-600 to-purple-600'],
      sharedButton: false,
    },
    {
      path: 'src/app/billing/plans/internet/page.tsx',
      legacy: ['from-cyan-500 to-indigo-600', 'hover:scale-[1.02]', 'active:scale-[0.98]'],
      sharedButton: false,
    },
    {
      path: 'src/app/executive/page.tsx',
      legacy: ['bg-blue-600 hover:bg-blue-500 text-white'],
      sharedButton: false,
    },
    {
      path: 'src/app/infrastructure/device-access/page.tsx',
      legacy: ['bg-blue-600 hover:bg-blue-700 text-white'],
      sharedButton: false,
    },
    {
      path: 'src/app/ipam/subnets/new/page.tsx',
      legacy: ['bg-cyan-600 hover:bg-cyan-500 text-white', 'shadow-[rgba(6,182,212,0.2)]'],
      sharedButton: false,
    },
    {
      path: 'src/app/users/import/page.tsx',
      legacy: ['bg-primary hover:bg-primary-dark', 'var(--gradient-primary)', 'hover:shadow-[rgba(6,182,212,0.25)]'],
      sharedButton: false,
    },
    {
      path: 'src/components/features/automation/AWXController.tsx',
      legacy: ['bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-500/20'],
      sharedButton: false,
    },
    {
      path: 'src/components/ui/DataTable.tsx',
      legacy: ['bg-primary text-primary-foreground'],
      sharedButton: false,
    },
    {
      path: 'src/app/profile/page.tsx',
      legacy: ['bg-primary-600 hover:bg-primary-500 text-white', 'bg-emerald-600 hover:bg-emerald-500 text-white'],
      sharedButton: false,
    },
    {
      path: 'src/app/topology/page.tsx',
      legacy: ['shadow-lg shadow-[rgba(6,182,212,0.2)]'],
      sharedButton: false,
    },
    {
      path: 'src/app/automation/templates/page.tsx',
      legacy: ['shadow-lg shadow-[rgba(6,182,212,0.2)]'],
      sharedButton: true,
    },
    {
      path: 'src/app/infrastructure/zabbix/page.tsx',
      legacy: ['shadow-lg shadow-[rgba(6,182,212,0.2)]', 'shadow-lg shadow-[rgba(79,70,229,0.2)]'],
      sharedButton: true,
    },
    {
      path: 'src/app/automation/ztp/page.tsx',
      legacy: ['shadow-xl shadow-[rgba(6,182,212,0.2)]', 'shadow-xl shadow-[rgba(6,182,212,0.3)]'],
      sharedButton: true,
    },
    {
      path: 'src/app/billing/vouchers/page.tsx',
      legacy: ['shadow-lg shadow-cyan-500/10'],
      sharedButton: true,
    },
    {
      path: 'src/app/radius/profiles/[name]/page.tsx',
      legacy: ['text-[9px] text-sky-400 hover:bg-zinc-800 hover:text-sky-300'],
      sharedButton: true,
    },
    {
      path: 'src/context/TimeRangeContext.tsx',
      legacy: ['bg-primary text-primary-foreground', 'shadow-lg shadow-primary/10', 'transition-all'],
      sharedButton: false,
    },
    {
      path: 'src/components/features/radius/nas/NasControlHeader.tsx',
      legacy: ['bg-sky-500', 'hover:bg-sky-400', 'focus-visible:ring-sky-500'],
      sharedButton: true,
    },
    {
      path: 'src/app/radius/nas/page.tsx',
      legacy: ['focus-visible:ring-2 focus-visible:ring-sky-500/40', 'focus-visible:ring-2 focus-visible:ring-sky-500/60'],
      sharedButton: true,
    },
    {
      path: 'src/components/features/radius/nas/NasTable.tsx',
      legacy: ['bg-sky-500 text-zinc-950 shadow-sm', 'focus-visible:ring-2 focus-visible:ring-sky-500/40'],
      sharedButton: false,
    },
    {
      path: 'src/components/features/radius/nas/NasOperationalEvents.tsx',
      legacy: ['text-sky-400 hover:text-sky-300'],
      sharedButton: false,
      requiresActionToken: false,
    },
    {
      path: 'src/components/features/radius/nas/NasDnsForensics.tsx',
      legacy: ['focus:border-sky-500/60'],
      sharedButton: false,
      requiresActionToken: false,
    },
  ])('uses the neutral action treatment in $path', ({ path, legacy, sharedButton, requiresActionToken = true }) => {
    const contents = source(path);

    if (sharedButton) {
      expect(contents).toContain('<Button');
    } else if (requiresActionToken) {
      expect(contents).toContain('bg-action-primary');
    }
    legacy.forEach((className) => expect(contents).not.toContain(className));
  });
});
