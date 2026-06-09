import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import reactHooks from "eslint-plugin-react-hooks";

/** @type {import('eslint').Linter.Config[]} */
const eslintConfig = [
  ...nextVitals,
  ...nextTs,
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
      "@next/next/no-img-element": "off",
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": ["error", { "argsIgnorePattern": "^_", "varsIgnorePattern": "^_" }],
      "no-console": ["warn", { "allow": ["warn", "error", "info"] }],
      "react-hooks/exhaustive-deps": "error",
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
  },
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
