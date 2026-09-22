// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add a visual contract for the RADIUS user forensic route.
// REASON  : The route retained bespoke zinc surfaces, elevated panels, and an inconsistent page shell.
// IMPACT  : Frontend route visual-contract coverage only; data and action behavior are unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

import type { ReactNode } from "react";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/next-compat", () => ({
 useParams: () => ({ username: "alice" }),
 useRouter: () => ({ back: vi.fn() }),
}));

vi.mock("@/hooks/useRadiusData", () => ({
 useRadiusUser: () => ({
  data: {
   groups: ["operations"],
   data_quota_mb: 100,
   time_quota_hours: 10,
   bandwidth_limit_kbps: 10240,
   upload_limit_kbps: 5120,
  },
  isLoading: false,
 }),
 useActiveSessions: () => ({
  data: [{
   acct_start_time: "2026-09-17T09:00:00Z",
   framed_ip_address: "192.0.2.10",
   nas_ip_address: "192.0.2.1",
   hostname: "alice-laptop",
   vendor: "Example Networks",
   os: "Linux",
   mac_address: "00:11:22:33:44:55",
   acct_session_id: "session-1234",
  }],
  isLoading: false,
 }),
 useUserUsage: () => ({
  data: { total_bytes_in: 1024, total_bytes_out: 2048 },
  isLoading: false,
 }),
 useUserDevices: () => ({
  data: [{
   device_type: "laptop",
   os: { family: "Linux" },
   hostname: "alice-laptop",
   vendor: "Example Networks",
   mac: "00:11:22:33:44:55",
   session_count: 1,
  }],
  isLoading: false,
 }),
 useUserDomains: () => ({
  data: [{ domain: "example.net", hits: 3 }],
  isLoading: false,
 }),
 useUserQuotaUsage: () => ({
  data: {
   daily_time_seconds: 60,
   daily_data_bytes: 1024,
   monthly_time_seconds: 3600,
   monthly_data_bytes: 1024 * 1024,
  },
  isLoading: false,
 }),
}));

vi.mock("@/services/radius-api", () => ({
 disconnectSession: vi.fn(),
 disconnectUserSessions: vi.fn(),
}));

vi.mock("@/context/ToastContext", () => ({
 useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn() }),
}));

vi.mock("@/hooks/useConfirmAction", () => ({
 useConfirmAction: () => ({ confirmAction: vi.fn() }),
}));

vi.mock("@/components/widgets/analytics/TrafficTrendChart", () => ({
 TrafficTrendChart: () => <div data-testid="traffic-trend" />,
}));

vi.mock("@/components/features/radius/CoAAuditLog", () => ({
 CoAAuditLog: () => <div data-testid="coa-audit-log" />,
}));

vi.mock("@/components/ui/ScrollArea", () => ({
 ScrollArea: ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={className}>{children}</div>
 ),
}));

import UserForensicPage from "./page";

describe("RADIUS user forensic visual contract", () => {
 it("uses semantic shell and flat enterprise panels", () => {
  const { container } = render(
   <MemoryRouter>
    <UserForensicPage />
   </MemoryRouter>,
  );

  const shell = container.querySelector('[data-testid="user-forensic-page"]');
  expect(shell).not.toBeNull();
  expect(shell).toHaveClass("min-h-screen", "bg-background", "text-foreground");

  const header = container.querySelector('[data-ui-contract="page-header"]');
  expect(header).not.toBeNull();
  expect(header).toHaveClass("border-border", "bg-surface-1", "rounded-none");

  const panels = container.querySelectorAll('[data-ui-contract="forensic-panel"]');
  expect(panels).toHaveLength(7);
 panels.forEach((panel) => {
  expect(panel).toHaveClass("border-border", "bg-surface-1", "rounded-none");
  expect(panel).not.toHaveClass("shadow-md", "transition-all");
 });

 expect(container.querySelector('[class*="bg-[#"]')).toBeNull();
 });
});
