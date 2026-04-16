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
  // Override: Allow UI internals to use Radix directly
  {
    files: ["**/components/ui/**/*.ts", "**/components/ui/**/*.tsx", "**/components/@cniap/**/*.ts", "**/components/@cniap/**/*.tsx"],
    rules: {
      "no-restricted-imports": "off"
    }
  },
  // Override: Custom hooks that manage external state (WebSocket, timers, DOM)
  // legitimately need to mutate refs inside useCallback — React Compiler rules
  // don't apply since we do not use babel-plugin-react-compiler in this project.
  {
    files: ["**/hooks/**/*.ts", "**/hooks/**/*.tsx"],
    rules: {
      "react-hooks/immutability": "off",
    }
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
    "**/node_modules/**",
    "public/*.js"
  ]),
]);

export default eslintConfig;
