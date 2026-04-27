function fixHostSelectorTransformation() {
  return {
    postcssPlugin: "fix-host-selector-transformation",
    Rule(rule) {
      if (rule.selector && rule.selector.includes(":host:not(#\\#)")) {
        rule.selector = rule.selector.replace(/:host:not\(#\\#\)/g, ":host");
      }
    },
  };
}

fixHostSelectorTransformation.postcss = true;

module.exports = fixHostSelectorTransformation;

