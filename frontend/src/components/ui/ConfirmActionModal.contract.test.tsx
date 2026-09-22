// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for destructive confirmation semantics and explicit button types.
// REASON  : Destructive confirmation must remain visually isolated from neutral actions, and implicit submit buttons are unsafe inside extensible dialog content.
// IMPACT  : Shared confirmation modal contract coverage only; confirmation callbacks and dialog state remain unchanged.
// REF     : UI-ACTION-TOKEN-2026-09-17

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/components/ui/ConfirmActionModal.tsx', 'utf8');

describe('confirm action modal contract', () => {
  it('keeps danger confirmations on the destructive variant', () => {
    const dangerConfig = source.match(/danger:\s*{([\s\S]*?)\n\s*},\n\s*critical:/)?.[1];

    expect(dangerConfig).toContain('variant: "destructive"');
  });

  it('declares an explicit type for every native button', () => {
    const buttonTags = [...source.matchAll(/<button\b[\s\S]*?>/g)].map(([tag]) => tag);

    expect(buttonTags.length).toBeGreaterThan(0);
    buttonTags.forEach((tag) => expect(tag).toContain('type='));
  });
});
