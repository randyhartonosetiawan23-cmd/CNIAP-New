// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for the monitoring page heading in theater mode.
// REASON  : Theater mode hides DashboardGrid's visual header, leaving the route without an h1.
// IMPACT  : Monitoring page semantics only; theater layout and dashboard behavior are unchanged.
// REF     : UI-AUDIT-PAGE-POLISH-2026-09-16

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/context/LayoutContext", () => ({
  useLayout: () => ({ isTheaterMode: true, setTheaterMode: vi.fn() }),
}));

vi.mock("@/context/WidgetRegistryContext", () => ({
  WidgetRegistryProvider: ({ children }: { children: React.ReactNode }) => children,
  useWidgetRegistry: () => ({ dashboards: [], switchDashboard: vi.fn() }),
}));

vi.mock("@/components/features/engine/DashboardGrid", () => ({
  DashboardGrid: () => <div>Dashboard content</div>,
}));

vi.mock("@/components/features/monitoring/TieredBreadcrumbs", () => ({
  TieredBreadcrumbs: () => <div>Breadcrumbs</div>,
}));

import MonitoringPage from "@/app/monitoring/page";

describe("MonitoringPage", () => {
  it("retains a semantic route heading in theater mode", () => {
    render(<MonitoringPage />);

    expect(screen.getByRole("heading", { level: 1, name: "Engineering Monitoring" })).toBeInTheDocument();
  });
});
