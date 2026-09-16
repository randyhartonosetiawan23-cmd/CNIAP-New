// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage that alert-source failures are not shown as an all-clear state.
// REASON  : Endpoint failures were converted to empty arrays and misrepresented as healthy operations.
// IMPACT  : Alerts page loading/error/empty-state semantics; endpoint contracts are unchanged.
// REF     : UI-AUDIT-PAGE-POLISH-2026-09-16

import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", () => ({
  apiFetch: vi.fn().mockRejectedValue(new Error("offline")),
}));

vi.mock("@/context/ToastContext", () => ({
  useToast: () => ({ showError: vi.fn(), showSuccess: vi.fn() }),
}));

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children?: React.ReactNode }) => children,
  motion: { div: ({ children }: { children?: React.ReactNode }) => <div>{children}</div> },
}));

import AlertsPage from "@/app/alerts/page";

describe("AlertsPage", () => {
  it("shows a degraded state instead of All Clear when every source fails", async () => {
    render(<MemoryRouter><AlertsPage /></MemoryRouter>);

    expect(await screen.findByRole("alert")).toHaveTextContent(/unable to load alert sources/i);
    await waitFor(() => expect(screen.queryByText("All Clear")).not.toBeInTheDocument());
    expect(screen.getAllByText("N/A")).toHaveLength(6);
  });
});
