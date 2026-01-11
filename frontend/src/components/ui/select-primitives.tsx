/**
 * Legacy compatibility - Re-export Radix Select primitives
 * @deprecated Import from '@radix-ui/react-select' or use the composed '@/components/@cniap/ui' Select instead
 */

/* eslint-disable no-restricted-imports -- This IS the primitive source */

export {
    Root as SelectRoot,
    Group as SelectGroup,
    Value as SelectValue,
    Trigger as SelectTrigger,
    Content as SelectContent,
    Label as SelectLabel,
    Item as SelectItem,
    Separator as SelectSeparator,
    ScrollUpButton as SelectScrollUpButton,
    ScrollDownButton as SelectScrollDownButton,
    Portal as SelectPortal,
    Viewport as SelectViewport,
    ItemText as SelectItemText,
    ItemIndicator as SelectItemIndicator,
    Icon as SelectIcon,
} from '@radix-ui/react-select';
