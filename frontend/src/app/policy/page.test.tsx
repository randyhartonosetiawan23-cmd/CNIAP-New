// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for the Policy deployment-history workflow.
// REASON  : The History control was wired to an empty callback despite a supported backend endpoint.
// IMPACT  : Policy history UI coverage only; deployment and rollback contracts are unchanged.
// REF     : UI-AUDIT-PAGE-POLISH-2026-09-16

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const getHistory = vi.hoisted(() => vi.fn().mockResolvedValue({
  count: 1,
  deployments: [{ version: 7, timestamp: "2026-09-16T00:00:00Z", policies: Array.from({ length: 12 }, () => ({})), targets: ["radius"], status: "deployed", deployed_by: "operator" }],
}));

vi.mock("@/services/policy-api", () => ({
  policyApi: {
    getRules: vi.fn().mockResolvedValue([]),
    getStats: vi.fn().mockResolvedValue({ total_rules: 0, active_rules: 0, total_hits: 0, ab_tests_running: 0, scopes_distribution: {} }),
    getHistory,
  },
}));
vi.mock("@/context/ToastContext", () => ({ useToast: () => ({ showError: vi.fn(), showSuccess: vi.fn() }) }));
vi.mock("@/components/features/policy/PolicyControlHeader", () => ({
  PolicyControlHeader: ({ onHistory }: { onHistory: () => void }) => <button onClick={onHistory}>History</button>,
}));
vi.mock("@/components/features/policy/PolicyObservabilityGrid", () => ({ PolicyObservabilityGrid: () => null }));
vi.mock("@/components/features/policy/PolicyFilterPanel", () => ({ PolicyFilterPanel: () => null }));
vi.mock("@/components/features/policy/PolicyTable", () => ({ PolicyTable: () => null }));
vi.mock("@/components/features/policy/PolicyBuilderModal", () => ({ PolicyBuilderModal: () => null }));
vi.mock("@/components/ui/ConfirmActionModal", () => ({ ConfirmActionModal: () => null }));
vi.mock("@/components/ui/Modal", () => ({
  Modal: ({ open, title, children }: { open: boolean; title: string; children: React.ReactNode }) => open ? <section><h2>{title}</h2>{children}</section> : null,
}));

import PolicyPage from "@/app/policy/page";

describe("PolicyPage", () => {
  it("loads and displays deployment history", async () => {
    render(<PolicyPage />);
    fireEvent.click(await screen.findByRole("button", { name: "History" }));

    expect(await screen.findByRole("heading", { name: "Deployment History" })).toBeInTheDocument();
    expect(await screen.findByText("Version 7")).toBeInTheDocument();
    expect(screen.getByText("12 rules")).toBeInTheDocument();
    expect(getHistory).toHaveBeenCalledWith(20);
  });
});
