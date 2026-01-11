/**
 * @cniap/ui - Primitives Index
 * Central export for all UI primitives
 */

export { Button, buttonVariants, type ButtonProps } from './Button';
export { Input, type InputProps } from './Input';
export { Modal, ModalBody, ModalFooter, type ModalProps } from './Modal';
export { Select, type SelectProps, type SelectOption } from './Select';
export { Tooltip, TooltipProvider, type TooltipProps } from './Tooltip';
export { Tabs, TabList, Tab, TabPanel, type TabsProps, type TabProps, type TabPanelProps } from './Tabs';
export { Card, CardHeader, CardContent, CardFooter, cardVariants, type CardProps, type CardHeaderProps } from './Card';
export { Progress, CircularProgress, type ProgressProps, type CircularProgressProps } from './Progress';
export { Badge, StatusBadge, badgeVariants, type BadgeProps, type StatusBadgeProps } from './Badge';

// New primitives
export { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from './Accordion';
export { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription, DialogOverlay, DialogPortal, DialogClose } from './Dialog';
export { Popover, PopoverTrigger, PopoverContent, PopoverAnchor } from './Popover';
export { ScrollArea, ScrollBar } from './ScrollArea';
export { Sheet, SheetTrigger, SheetContent, SheetHeader, SheetFooter, SheetTitle, SheetDescription, SheetClose, SheetOverlay, SheetPortal } from './Sheet';

// Utility primitives
export { Slot, Slottable } from './Slot';
export {
    SelectRoot,
    SelectGroup,
    SelectValue,
    SelectTrigger,
    SelectContent,
    SelectLabel,
    SelectItem,
    SelectSeparator,
    SelectScrollUpButton,
    SelectScrollDownButton,
} from './SelectPrimitives';


