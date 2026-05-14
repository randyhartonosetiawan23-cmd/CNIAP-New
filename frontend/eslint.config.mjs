import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import reactHooks from "eslint-plugin-react-hooks";

/** @type {import('eslint').Linter.Config[]} */
const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  // Strict Rules for Best Practices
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
  // Override: Custom hooks that manage external state
  {
    files: ["**/hooks/**/*.ts", "**/hooks/**/*.tsx"],
    rules: {
      "react-hooks/immutability": "off",
    }
  },
  // Ignores
  {
    ignores: [
      ".next/**",
      ".next-local/**",
      ".next-e2e/**",
      ".next-docker/**",
      ".next-build-*/**",
      "out/**",
      "build/**",
      "coverage/**",
      "next-env.d.ts",
      "**/node_modules/**",
      "public/*.js",
      "dev/**",
      "tmp/**",
      "**/.*next*/**"
    ]
  }
];

export default eslintConfig;
