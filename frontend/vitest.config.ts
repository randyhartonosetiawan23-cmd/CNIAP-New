// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Use the native ESM directory value for Vitest path aliases.
// REASON  : Vite 8 warns when the legacy CommonJS __dirname value is used by its native config loader.
// IMPACT  : Test configuration path resolution only; test environments and assertions remain unchanged.
// REF     : VITEST-NATIVE-CONFIG-2026-09-17

import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
    plugins: [react()],
    test: {
        // jsdom pulls in transitive deps that currently trigger ERR_REQUIRE_ESM in this repo's Node+Vitest combo.
        // happy-dom is lighter and avoids that incompatibility while keeping DOM APIs for component tests.
        environment: "happy-dom",
        globals: true,
        setupFiles: ["./src/test/setup.ts"],
        include: ["src/**/*.{test,spec}.{ts,tsx}"],
        exclude: ["node_modules", ".next", "e2e/**"],
        coverage: {
            provider: "v8",
            reporter: ["text", "lcov"],
            include: ["src/**/*.{ts,tsx}"],
            exclude: [
                "src/**/*.{test,spec}.{ts,tsx}",
                "src/test/**",
                "src/app/**",       // Next.js app dir — integration territory
                "src/**/*.d.ts",
            ],
        },
    },
    resolve: {
        alias: {
            "@": path.resolve(import.meta.dirname, "./src"),
        },
    },
});
