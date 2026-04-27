import { createRequire } from 'module';
const require = createRequire(import.meta.url);

const postcssConfig = {
  plugins: [
    require.resolve("@tailwindcss/postcss"),
    require.resolve("postcss-nested"),
    // [STABILITY] Custom fix for :host selector transformation bug
    require.resolve("./postcss-plugins/fix-host-selector-transformation.cjs")
  ],
};

export default postcssConfig;
