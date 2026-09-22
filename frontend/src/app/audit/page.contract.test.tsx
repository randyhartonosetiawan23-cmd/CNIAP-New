// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add a visual contract for the audit and security route.
// REASON  : The route retained bespoke dark surfaces and compact controls outside the shared enterprise layer.
// IMPACT  : Frontend route visual-contract coverage only; audit data and permission behavior are unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/next-compat", () => ({
 useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/context/ToastContext", () => ({
 useToast: () => ({ showError: vi.fn(), showSuccess: vi.fn() }),
}));

vi.mock("@/services/audit-api", () => ({
 auditService: {
  getAuditLogs: vi.fn().mockResolvedValue({ data: [] }),
  getIpRules: vi.fn().mockResolvedValue([]),
  createIpRule: vi.fn(),
  deleteIpRule: vi.fn(),
 },
}));

import AuditPage from "./page";

describe("Audit page visual contract", () => {
 it("uses semantic route and telemetry surfaces", () => {
  const { container } = render(
   <MemoryRouter>
    <AuditPage />
   </MemoryRouter>,
  );

  const page = container.querySelector('[data-testid="audit-page"]');
  expect(page).not.toBeNull();
  expect(page).toHaveClass("min-h-screen", "bg-background", "text-foreground");

  const header = container.querySelector('[data-ui-contract="page-header"]');
  expect(header).not.toBeNull();
  expect(header).toHaveClass("border-border", "bg-surface-1", "rounded-none");

  const metrics = container.querySelectorAll('[data-ui-contract="audit-metric"]');
  expect(metrics).toHaveLength(3);
  metrics.forEach((metric) => {
   expect(metric).toHaveClass("border-border", "bg-surface-1", "rounded-none");
  });

  const toolbar = container.querySelector('[data-ui-contract="audit-toolbar"]');
  expect(toolbar).not.toBeNull();
  expect(toolbar).toHaveClass("border-border", "bg-surface-1", "rounded-none");

  expect(container.querySelector('[class*="bg-[#"]')).toBeNull();
 });
});
