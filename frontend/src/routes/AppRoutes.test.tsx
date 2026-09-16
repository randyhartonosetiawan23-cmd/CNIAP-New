// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for the router-bandwidth page registration.
// REASON  : The page existed in the application tree but its public route resolved to Not Found.
// IMPACT  : Frontend route registry coverage only; page and API contracts are unchanged.
// REF     : UI-AUDIT-PAGE-POLISH-2026-09-16

import { render, screen } from "@testing-library/react";
import { MemoryRouter, Outlet } from "react-router";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/layouts/RootLayout", () => ({ RootLayout: () => <Outlet /> }));
vi.mock("@/layouts/RadiusSessionsLayout", () => ({ RadiusSessionsLayout: () => <Outlet /> }));
vi.mock("@/app/monitoring/router-bandwidth/page", () => ({
  default: () => <h1>Router Bandwidth Route</h1>,
}));
vi.mock("@/app/not-found", () => ({ default: () => <h1>Not Found</h1> }));

import { AppRoutes } from "@/routes/AppRoutes";

describe("AppRoutes", () => {
  it("registers the router bandwidth monitoring page", async () => {
    render(
      <MemoryRouter initialEntries={["/monitoring/router-bandwidth"]}>
        <AppRoutes />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: "Router Bandwidth Route" })).toBeInTheDocument();
  });
});
