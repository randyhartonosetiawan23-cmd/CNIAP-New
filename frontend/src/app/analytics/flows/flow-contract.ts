// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Define the NetFlow Browser top-talker response contract,
//               including represented unique-IP metadata.
// REASON      : The Rust aggregator publishes aggregate `bytes`, `packets`,
//               `flows`, and `rank` fields rather than directional bytes.
// RISK        : Incorrect field assumptions render invalid totals and progress
//               values in the legacy analytics page.
// MITIGATION  : Keep the contract local to the page and normalize the displayed
//               byte total through a tested helper.
// TESTING     : Required: flow contract unit test, TypeScript, ESLint, and build.
// APPROVAL    : Pending repository review.
// REF         : CNIAP-FLOW-TOPTALKER-CONTRACT-2026-08-29
// ============================================================

export interface FlowTopTalker {
  ip: string;
  hostname?: string | null;
  bytes: number;
  packets: number;
  flows: number;
  rank: number;
}

export interface FlowTopTalkersResponse {
  timestamp: string | null;
  window_seconds: number;
  talkers: FlowTopTalker[];
  total_unique_ips: number;
  last_updated: string | null;
}

export function getTopTalkerBytes(talker: FlowTopTalker): number {
  return Number.isFinite(talker.bytes) && talker.bytes >= 0 ? talker.bytes : 0;
}
