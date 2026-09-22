// [DATE: 2026-09-01] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE: Exclude generated frontend verification artifacts from source linting.
// REASON: Playwright and Vite output is bundled JavaScript, not maintained source.
// IMPACT: Frontend lint runs cover repository source without generated artifacts.
// REF: FRONTEND-LINT-GENERATED-OUTPUT-2026-09-01

import tsPlugin from "@typescript-eslint/eslint-plugin";
import reactHooks from "eslint-plugin-react-hooks";

/** @type {import('eslint').Linter.Config[]} */
const eslintConfig = [
  {
    ignores: [
      "out/**",
      "build/**",
      "coverage/**",
      "**/node_modules/**",
      "public/*.js",
      "dist/**",
      "dev/**",
      "tmp/**",
      "**/.*next*/**",
      // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
      // CHANGE  : Ignore Vite build output directories used by unit/E2E verification builds.
      // REASON  : Generated minified bundles under .vite were linted as source, producing thousands of false errors.
      // IMPACT  : Frontend lint stability for pnpm test and Playwright preview workflows.
      // REF     : NAS-ACTIVE-SESSIONS-NUMERIC-BOUNDARY-2026-08-22
      ".vite/**",
      "playwright-report/**",
      "test-results/**",
      ".probe*.mjs"
    ]
  },
  ...tsPlugin.configs["flat/recommended"],
  {
    plugins: {
      "react-hooks": reactHooks,
    },
    settings: {
      react: {
        version: "19.0.0",
      },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": ["error", { "argsIgnorePattern": "^_", "varsIgnorePattern": "^_" }],
      "no-console": ["warn", { "allow": ["warn", "error", "info"] }],
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
      "react-hooks/static-components": "error",
      "react-hooks/use-memo": "error",
      "react-hooks/preserve-manual-memoization": "error",
      "react-hooks/incompatible-library": "warn",
      "react-hooks/immutability": "error",
      "react-hooks/globals": "error",
      "react-hooks/refs": "error",
      "react-hooks/set-state-in-effect": "error",
      "react-hooks/error-boundaries": "error",
      "react-hooks/purity": "error",
      "react-hooks/set-state-in-render": "error",
      "react-hooks/unsupported-syntax": "warn",
      "react-hooks/config": "error",
      "react-hooks/gating": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "no-restricted-imports": ["warn", {
        "patterns": [
          {
            "group": ["@radix-ui/*"],
            "message": "Prefer @cniap/ui components over direct Radix imports."
          }
        ],
        "paths": [
          {
            "name": "styled-jsx",
            "message": "styled-jsx is deprecated. Use Tailwind CSS instead."
          }
        ]
      }],
    }
  },
  {
    files: ["**/components/ui/**/*.ts", "**/components/ui/**/*.tsx", "**/components/@cniap/**/*.ts", "**/components/@cniap/**/*.tsx"],
    rules: {
      "no-restricted-imports": "off"
    }
  },
  {
    files: ["**/hooks/**/*.ts", "**/hooks/**/*.tsx"],
    rules: {
      "react-hooks/immutability": "off",
    }
  }
];

export default eslintConfig;
