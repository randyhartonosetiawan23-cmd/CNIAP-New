import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const routeSource = readFileSync('src/app/radius/guests/page.tsx', 'utf8');
const workspaceSource = readFileSync('src/components/features/radius/users/UserRegistryWorkspace.tsx', 'utf8');
const headerSource = readFileSync('src/components/features/radius/users/UserControlHeader.tsx', 'utf8');

describe('Guest registry visual contract', () => {
  it('delegates to the shared registry with semantic surfaces and keyboard-visible controls', () => {
    expect(routeSource).toContain('<UserRegistryWorkspace kind="guests"');
    expect(headerSource).toContain('data-ui-contract="page-header"');
    expect(headerSource).toContain('bg-surface-1');
    expect(headerSource).toContain('h-9');
    expect(headerSource).toContain('focus-visible:ring-2');
    expect(workspaceSource).toContain('bg-surface-0');
    for (const source of [routeSource, workspaceSource, headerSource]) expect(source).not.toMatch(
      /bg-\[#|bg-zinc|border-zinc|text-zinc|transition-all|active:scale|shadow-(?:inner|2xl|\[)/,
    );
  });
});
