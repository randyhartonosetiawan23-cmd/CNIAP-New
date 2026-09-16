// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for functional Policy table pagination.
// REASON  : Rows-per-page and arrow controls changed visual state without changing displayed rows.
// IMPACT  : Policy table client-side pagination coverage only; API contracts are unchanged.
// REF     : UI-AUDIT-PAGE-POLISH-2026-09-16

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PolicyRule } from "@/services/policy-api";
import { PolicyTable } from "@/components/features/policy/PolicyTable";

function makePolicy(id: number): PolicyRule {
  return {
    id,
    name: `Policy ${id}`,
    slug: `policy-${id}`,
    description: null,
    scope: "authorization",
    effect: "permit",
    priority: id,
    is_active: true,
    version: 1,
    conditions: { operator: "AND", rules: [] },
    actions: [],
    valid_from: null,
    valid_until: null,
    tags: [],
    hit_count: 0,
    last_hit_at: null,
    ab_test_enabled: false,
    ab_test_percentage: 0,
    created_at: "2026-09-16T00:00:00Z",
    updated_at: null,
    created_by: null,
    updated_by: null,
  };
}

describe("PolicyTable", () => {
  it("moves between actual row pages", () => {
    render(<PolicyTable data={Array.from({ length: 21 }, (_, index) => makePolicy(index + 1))} loading={false} onEdit={vi.fn()} onRefresh={vi.fn()} />);

    expect(screen.getByText("Policy 1")).toBeInTheDocument();
    expect(screen.queryByText("Policy 21")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.queryByText("Policy 1")).not.toBeInTheDocument();
    expect(screen.getByText("Policy 21")).toBeInTheDocument();
  });
});
