const postcssConfig = {
  plugins: [
    "@tailwindcss/postcss",
    ["postcss-preset-env", {
      stage: 0,
      features: {
        'color-mix': true,
        'custom-properties': true,
        'nesting-rules': true,
        'color-functional-notation': true,
        'oklab-query': true,
        'double-position-gradients': true
      },
      browsers: "chrome >= 80, firefox >= 80, safari >= 13, edge >= 80",
      preserve: false, // Force fallbacks to be the only output for maximum compatibility
      autoprefixer: { grid: true }
    }],
    // [STABILITY] Custom fix for :host selector transformation bug
    {
      postcssPlugin: 'fix-host-selector-transformation',
      Rule(rule) {
        if (rule.selector && rule.selector.includes(':host:not(#\\#)')) {
          rule.selector = rule.selector.replace(/:host:not\(#\\#\)/g, ':host');
        }
      }
    }
  ],
};

export default postcssConfig;
