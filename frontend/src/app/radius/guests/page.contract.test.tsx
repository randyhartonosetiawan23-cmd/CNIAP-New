// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add a visual contract for the guest device registry route.
// REASON  : The route retained bespoke zinc surfaces, physical scale effects, and noncanonical controls.
// IMPACT  : Frontend route visual-contract coverage only; guest data and mutation behavior are unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const routeSource = readFileSync("src/app/radius/guests/page.tsx", "utf8");

describe("Guest registry visual contract", () => {
 it("uses semantic surfaces and avoids physical interaction treatments", () => {
  expect(routeSource).toContain('data-ui-contract="page-header"');
  expect(routeSource).toContain("bg-background");
  expect(routeSource).toContain("bg-surface-1");
  expect(routeSource).toContain("h-9");
  expect(routeSource).toContain("focus-visible:ring-2");
  expect(routeSource).not.toMatch(
   /bg-\[#|bg-zinc|border-zinc|text-zinc|transition-all|active:scale|shadow-(?:inner|2xl|\[)/,
  );
 });
});
