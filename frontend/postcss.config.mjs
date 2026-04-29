import { createRequire } from 'module';
const require = createRequire(import.meta.url);

const postcssConfig = {
  plugins: [
    "@tailwindcss/postcss",
    "postcss-nested",
    // [STABILITY] Custom fix for :host selector transformation bug
    "./postcss-plugins/fix-host-selector-transformation.cjs"
  ],
};

export default postcssConfig;
