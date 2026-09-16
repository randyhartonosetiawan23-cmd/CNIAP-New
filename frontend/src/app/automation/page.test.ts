// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for honest NAS automation status mapping.
// REASON  : Inventory responses do not contain reachability and must not be presented as online.
// IMPACT  : Automation inventory status semantics only; command and backup contracts are unchanged.
// REF     : UI-AUDIT-PAGE-POLISH-2026-09-16

import { describe, expect, it } from "vitest";
import { mapNasToDevice } from "@/app/automation/page";

describe("mapNasToDevice", () => {
  it("keeps reachability unknown when inventory has no health field", () => {
    expect(mapNasToDevice({
      id: 7,
      nasname: "10.20.30.1",
      shortname: "core-router",
      type: "mikrotik",
      ports: 16,
      description: null,
    })).toMatchObject({
      name: "core-router",
      ip: "10.20.30.1",
      status: "unknown",
    });
  });
});
