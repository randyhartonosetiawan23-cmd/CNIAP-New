import "@testing-library/jest-dom";
import { vi } from "vitest";

// ─── Mock @/lib/next-compat (replaces next/navigation) ──────────────────────
vi.mock("@/lib/next-compat", () => ({
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), forward: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
    usePathname: () => "/",
}));

// ─── Mock next/navigation (legacy compat, removed from deps) ─────────────────
vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
    usePathname: () => "/",
    useSearchParams: () => new URLSearchParams(),
}));

// ─── Mock next/font ──────────────────────────────────────────────────────────
vi.mock("next/font/google", () => ({
    Outfit: () => ({ className: "mock-font", variable: "--mock-font" }),
    Inter: () => ({ className: "mock-font", variable: "--mock-font" }),
}));

// ─── Browser APIs not in jsdom ───────────────────────────────────────────────
Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
    })),
});

// ─── Suppress noisy console.error in tests ───────────────────────────────────
const originalConsoleError = console.error;
console.error = (...args: unknown[]) => {
    const msg = typeof args[0] === "string" ? args[0] : "";
    if (
        msg.includes("Warning: ReactDOM.render") ||
        msg.includes("act(...)") ||
        msg.includes("Not implemented")
    ) {
        return;
    }
    originalConsoleError(...args);
};
