import postcssPresetEnv from "postcss-preset-env";

export default {
  plugins: [
    "@tailwindcss/postcss",
    postcssPresetEnv({
      stage: 3,
      features: {
        "color-mix": true,
      },
      preserve: false,
      browsers: "chrome >= 80, firefox >= 80, safari >= 13, edge >= 80",
    }),
  ],
};
