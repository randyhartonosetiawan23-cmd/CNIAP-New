import type { Config } from "tailwindcss";

const config: Config = {
    content: [
        "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
        "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
        "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    ],
    darkMode: "class", // Valid for v4 via strategy
    theme: {
        extend: {
            // Custom spacing values for enterprise dashboard layouts
            spacing: {
                "15": "3.75rem",    // 60px
                "25": "6.25rem",    // 100px
                "30": "7.5rem",     // 120px
                "37.5": "9.375rem", // 150px
                "50": "12.5rem",    // 200px
                "62.5": "15.625rem",// 250px
                "75": "18.75rem",   // 300px
                "87.5": "21.875rem",// 350px
                "100": "25rem",     // 400px
                "112.5": "28.125rem",// 450px
                "125": "31.25rem",  // 500px
                "150": "37.5rem",   // 600px
                "162.5": "40.625rem",// 650px
                "175": "43.75rem",  // 700px
                "200": "50rem",     // 800px
            },
            // Custom font sizes for dense UIs
            fontSize: {
                "2xs": ["0.625rem", { lineHeight: "0.875rem" }],  // 10px
                "xs-plus": ["0.6875rem", { lineHeight: "1rem" }], // 11px
            },
            colors: {
                // Semantic Token Mapping (Linked to globals.css variables)
                background: "var(--color-bg)",
                surface: {
                    DEFAULT: "var(--color-surface)",
                    highlight: "var(--color-surface-highlight)",
                },
                border: "var(--color-border)",

                // Text Colors
                foreground: {
                    DEFAULT: "var(--color-text-primary)",
                    muted: "var(--color-text-secondary)",
                },

                // Brand Colors
                primary: {
                    DEFAULT: "var(--color-primary)",
                    foreground: "var(--color-primary-fg)",
                    hover: "var(--color-primary-hover)",
                },

                accent: {
                    DEFAULT: "var(--color-accent)",
                    glow: "var(--color-accent-glow)",
                },

                // Status Colors (Hardcoded for consistency across themes)
                success: "var(--color-success)",
                warning: "var(--color-warning)",
                danger: "var(--color-danger)",
                info: "var(--color-info)",
            },
            fontFamily: {
                sans: ["var(--font-sans)"],
                mono: ["var(--font-mono)"],
            },
            animation: {
                "accordion-down": "accordion-down 0.2s ease-out",
                "accordion-up": "accordion-up 0.2s ease-out",
                "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
            },
            keyframes: {
                "accordion-down": {
                    from: { height: "0" },
                    to: { height: "var(--radix-accordion-content-height)" },
                },
                "accordion-up": {
                    from: { height: "var(--radix-accordion-content-height)" },
                    to: { height: "0" },
                },
            },
        },
    },
    plugins: [],
};
export default config;
