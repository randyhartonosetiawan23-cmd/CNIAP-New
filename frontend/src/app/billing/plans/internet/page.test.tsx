// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add accessible-name regression coverage for the Internet Plan form.
// REASON  : Visible labels were not programmatically associated with their controls.
// IMPACT  : Billing plan form semantics only; submission contracts are unchanged.
// REF     : UI-AUDIT-PAGE-POLISH-2026-09-16

import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ showError: vi.fn(), showSuccess: vi.fn() }));

vi.mock("@/lib/api-client", () => ({ apiFetch: vi.fn().mockResolvedValue([]) }));
vi.mock("@/context/ToastContext", () => ({ useToast: () => toast }));
vi.mock("@/hooks/useConfirmAction", () => ({
  useConfirmAction: () => ({ confirmDelete: vi.fn() }),
}));

import PlansPage from "@/app/billing/plans/internet/page";

describe("PlansPage", () => {
  it("associates every plan field with its visible label", async () => {
    render(<MemoryRouter><PlansPage /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Create New Plan" }));

    expect(await screen.findByRole("textbox", { name: "Plan Name" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Slug" })).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Price" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Type" })).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Validity (Days)" })).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Simultaneous Use" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Bandwidth Profile" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Activate Immediately" })).toBeInTheDocument();
  });
});
