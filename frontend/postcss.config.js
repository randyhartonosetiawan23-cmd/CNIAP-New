module.exports = {
  plugins: [
    require("@tailwindcss/postcss"),
    {
      postcssPlugin: "normalize-opacity",
      Declaration(decl) {
        // Fix Opacity Percentages
        if (decl.prop === "opacity" && decl.value.trim().endsWith("%")) {
          const num = parseFloat(decl.value);
          if (!isNaN(num)) {
            decl.value = (num / 100).toString();
          }
        }
        // Fix color-mix (if we can, but it's hard without a real parser)
        // For now, let's just focus on the opacity which is the most frequent error
      },
    },
  ],
};
