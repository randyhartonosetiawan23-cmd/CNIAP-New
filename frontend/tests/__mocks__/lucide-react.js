
const React = require('react');

// Universal Proxy for Lucide React
// Handles named imports (import { Camera } ...) and default import (import Lucide ...)
const proxy = new Proxy(
    {},
    {
        get: function (target, prop) {
            if (prop === '__esModule') return true;
            if (prop === 'default') return proxy; // Recursive for default.default...

            // Component Stub
            const IconComponent = (props) => {
                return React.createElement('svg', {
                    ...props,
                    'data-testid': `icon-${String(prop).toLowerCase()}`
                });
            };
            IconComponent.displayName = String(prop);
            return IconComponent;
        }
    }
);

module.exports = proxy;
