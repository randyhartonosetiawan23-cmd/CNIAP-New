// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for Zabbix source-outage semantics.
// REASON  : Failed endpoints were converted to empty arrays and presented as healthy zero values.
// IMPACT  : Zabbix loading/error/empty-state coverage only; endpoint contracts are unchanged.
// REF     : UI-AUDIT-PAGE-POLISH-2026-09-16

import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ showError: vi.fn(), showSuccess: vi.fn() }));

vi.mock("@/lib/api-client", () => ({
  apiFetch: vi.fn().mockRejectedValue(new Error("offline")),
}));
vi.mock("@/context/ToastContext", () => ({ useToast: () => toast }));
vi.mock("@/hooks/useConfirmAction", () => ({
  useConfirmAction: () => ({ confirmAction: vi.fn() }),
}));

import ZabbixPage from "@/app/infrastructure/zabbix/page";

describe("ZabbixPage", () => {
  it("shows unavailable metrics and never All Clear when every source fails", async () => {
    render(<MemoryRouter><ZabbixPage /></MemoryRouter>);

    expect(screen.queryByTitle("Zabbix Dashboard")).not.toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent(/unable to load zabbix data/i);
    await waitFor(() => expect(screen.queryByText("All Clear")).not.toBeInTheDocument());
    expect(screen.getAllByText("N/A")).toHaveLength(3);
  });
});
