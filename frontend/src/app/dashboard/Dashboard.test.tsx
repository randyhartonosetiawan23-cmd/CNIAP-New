
import { render, screen, waitFor } from "@testing-library/react";
import DashboardPage from "./page";
import { vi } from "vitest";

// Mock Dependencies
vi.mock("@/components/features/dashboard/DashboardClient", () => ({
    DashboardClient: () => <div data-testid="dashboard-client">Dashboard Client Loaded</div>
}));

vi.mock("@/context/AuthContext", () => ({
    useAuth: () => ({
        user: { name: "Test Admin", role: "admin" },
        loading: false
    })
}));

describe("Dashboard Page Integration", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    test("renders dashboard client correctly", () => {
        render(<DashboardPage />);
        expect(screen.getByTestId("dashboard-client")).toBeInTheDocument();
        expect(screen.getByText("Dashboard Client Loaded")).toBeInTheDocument();
    });
});
