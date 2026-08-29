// [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for the Rust top-talker payload shape.
// REASON  : The NetFlow Browser still expected directional byte fields that the
//           Rust aggregator does not publish, causing empty/invalid totals.
// IMPACT  : Frontend NetFlow Browser contract coverage only.
// REF     : CNIAP-FLOW-TOPTALKER-CONTRACT-2026-08-29

import { describe, expect, it } from 'vitest';
import { getTopTalkerBytes, type FlowTopTalker } from './flow-contract';

describe('flow top-talker contract', () => {
  it('uses the Rust aggregate byte field for display totals', () => {
    const talker: FlowTopTalker = {
      ip: '192.0.2.10',
      bytes: 4096,
      packets: 32,
      flows: 4,
      rank: 1,
      hostname: 'client.example',
    };

    expect(getTopTalkerBytes(talker)).toBe(4096);
  });
});
