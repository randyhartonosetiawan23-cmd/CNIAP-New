export default function normalizeOpacity() {
  return {
    postcssPlugin: 'normalize-opacity',
    Declaration(decl) {
      if (decl.prop === 'opacity') {
        const value = decl.value.trim();
        if (value.endsWith('%')) {
          const num = parseFloat(value);
          if (!isNaN(num)) {
            decl.value = (num / 100).toString();
          }
        }
      }
    }
  };
}
normalizeOpacity.postcss = true;
