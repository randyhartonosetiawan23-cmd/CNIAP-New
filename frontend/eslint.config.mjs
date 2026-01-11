import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Strict Rules for Best Practices
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": ["error", { "argsIgnorePattern": "^_", "varsIgnorePattern": "^_" }],
      "no-console": ["warn", { "allow": ["warn", "error", "info"] }],
      "react-hooks/exhaustive-deps": "error",
      "@typescript-eslint/consistent-type-imports": "error",

      // @cniap/ui Governance - Encourage centralized UI imports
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
  // Override: Allow @cniap/ui internals to use Radix directly
  {
    files: ["**/components/@cniap/**/*.ts", "**/components/@cniap/**/*.tsx"],
    rules: {
      "no-restricted-imports": "off"
    }
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "**/node_modules/**"
  ]),
]);

export default eslintConfig;
