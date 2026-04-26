const stripTextSizeAdjust = () => {
  return {
    postcssPlugin: 'strip-text-size-adjust',
    Declaration(decl) {
      if (
        (decl.prop === '-webkit-text-size-adjust' || decl.prop === 'text-size-adjust') && 
        (decl.value === '100%' || decl.value === '100')
      ) {
        decl.remove();
      }
    },
  };
};

stripTextSizeAdjust.postcss = true;

export default stripTextSizeAdjust;
