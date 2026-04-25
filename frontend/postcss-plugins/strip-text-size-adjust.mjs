export default function stripTextSizeAdjust() {
  return {
    postcssPlugin: 'strip-text-size-adjust',
    Declaration(decl) {
      // Firefox 135+ and some desktop browsers reject '100%' for -webkit-text-size-adjust.
      // We strip it from the build to ensure a Zero-Warning console.
      if (
        (decl.prop === '-webkit-text-size-adjust' || decl.prop === 'text-size-adjust') && 
        (decl.value === '100%' || decl.value === '100')
      ) {
        decl.remove();
      }
    },
  };
}
export const postcss = true;
