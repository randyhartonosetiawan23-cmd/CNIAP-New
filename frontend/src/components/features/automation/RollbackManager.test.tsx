// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add keyboard-visibility regression coverage for rollback actions.
// REASON  : Restore was hidden until pointer hover and was not discoverable to keyboard users.
// IMPACT  : Rollback checkpoint action presentation only; execution contracts are unchanged.
// REF     : UI-AUDIT-PAGE-POLISH-2026-09-16

import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/services/rollback-api", () => ({
  rollbackApi: {
    listSnapshots: vi.fn().mockResolvedValue({
      items: [{ id: "snap-1", device_name: "core-router", created_at: "2026-09-16T00:00:00Z", triggered_by: "operator" }],
    }),
    executeRollback: vi.fn(),
  },
}));

vi.mock("@/context/ToastContext", () => ({
  useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn() }),
}));

import RollbackManager from "@/components/features/automation/RollbackManager";

describe("RollbackManager", () => {
  it("keeps the restore action visible without pointer hover", async () => {
    render(<MemoryRouter><RollbackManager /></MemoryRouter>);

    const restore = await screen.findByRole("button", { name: /restore/i });
    expect(restore).not.toHaveClass("opacity-0");
    restore.focus();
    expect(restore).toHaveFocus();
  });
});
