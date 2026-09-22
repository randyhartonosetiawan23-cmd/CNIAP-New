// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add a regression contract for the single frontend icon system.
// REASON  : The frontend still declared retired package imports and bypassed the application-owned icon registries.
// IMPACT  : Frontend dependency and source-boundary validation only; runtime behavior is unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const projectRoot = resolve(process.cwd());
const sourceRoot = resolve(projectRoot, 'src');
const contractFile = resolve(sourceRoot, 'components', 'ui', 'IconSystem.contract.test.ts');
const registryFile = resolve(sourceRoot, 'lib', 'icons', 'index.ts');
const carbonRegistryFile = resolve(sourceRoot, 'lib', 'icons', 'carbon.ts');

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

describe('icon system contract', () => {
  it('removes the retired icon package from source, config, and lockfile', () => {
    const packageJson = JSON.parse(readFileSync(resolve(projectRoot, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
    };
    const lockfile = readFileSync(resolve(projectRoot, 'pnpm-lock.yaml'), 'utf8');
    const tsconfig = readFileSync(resolve(projectRoot, 'tsconfig.json'), 'utf8');

    expect(packageJson.dependencies?.['lucide-react']).toBeUndefined();
    expect(lockfile).not.toMatch(/(^|\n)\s*lucide-react(?:@|:)/);
    expect(tsconfig).not.toContain('"lucide-react"');
    expect(existsSync(resolve(sourceRoot, 'lib', 'icons', 'lucide-react.ts'))).toBe(false);
    expect(existsSync(resolve(sourceRoot, 'lib', 'icons', 'index.ts'))).toBe(true);
    expect(existsSync(carbonRegistryFile)).toBe(true);

    for (const filePath of sourceFiles(sourceRoot)) {
      if (filePath === contractFile) continue;
      const contents = readFileSync(filePath, 'utf8');
      expect(contents).not.toMatch(/from\s*["']lucide-react["']/);
      expect(contents).not.toMatch(/\bLucide(?:Icon|Props)\b/);
      if (filePath !== registryFile) {
        expect(contents).not.toMatch(/from\s*["']@tabler\/icons-react["']/);
      }
      if (filePath !== carbonRegistryFile) {
        expect(contents).not.toMatch(/from\s*["']@carbon\/icons-react["']/);
      }
    }
  });
});
