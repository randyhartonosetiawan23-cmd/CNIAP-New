import type { Config } from "tailwindcss";

/**
 * ============================================================================
 * CNIAP ENTERPRISE - TAILWIND v4 CONTENT CONFIGURATION
 * Version: 2.3.1-PRODUCTION
 *
 * [CRITICAL] This file explicitly controls which files Tailwind v4 scans for
 * class names. Without this, Tailwind v4 scans ALL files in the project,
 * including test artifacts, scratch scripts, and generated CSS files, which
 * causes corrupted arbitrary-value class names to appear in the compiled CSS.
 *
 * DO NOT DELETE THIS FILE.
 * ============================================================================
 */
const config: Config = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/providers/**/*.{js,ts,jsx,tsx,mdx}",
  ],
};

export default config;
