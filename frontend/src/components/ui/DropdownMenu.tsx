// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize shared dropdown surfaces, density, and focus states with the NAS shell.
// REASON  : Menus still used glassmorphism, oversized rounding, heavy shadows, and legacy hardcoded colors.
// IMPACT  : Dropdown presentation and keyboard focus only; menu state, selection, and callbacks remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route Tabler icon imports through the application icon registry.
// REASON  : Keep the external icon package behind one frontend-owned boundary.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

"use client"

import * as React from "react"
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu"
import { IconCheck as Check, IconChevronRight as ChevronRight, IconCircle as Circle } from "@/lib/icons"

import { cn } from "@/lib/utils"

const DropdownMenu = DropdownMenuPrimitive.Root

const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger

const DropdownMenuGroup = DropdownMenuPrimitive.Group

const DropdownMenuPortal = DropdownMenuPrimitive.Portal

const DropdownMenuSub = DropdownMenuPrimitive.Sub

const DropdownMenuRadioGroup = DropdownMenuPrimitive.RadioGroup

const DropdownMenuSubTrigger = React.forwardRef<
 React.ElementRef<typeof DropdownMenuPrimitive.SubTrigger>,
 React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.SubTrigger> & {
 inset?: boolean
 }
>(({ className, inset, children, ...props }, ref) => (
 <DropdownMenuPrimitive.SubTrigger
 ref={ref}
 className={cn(
 "flex cursor-default select-none items-center rounded-none px-2 py-1.5 text-xs outline-none text-foreground-secondary focus:bg-surface-highlight focus:text-foreground data-[state=open]:bg-surface-highlight",
 inset && "pl-8",
 className
 )}
 {...props}
 >
 {children}
 <ChevronRight className="ml-auto h-4 w-4 opacity-50" />
 </DropdownMenuPrimitive.SubTrigger>
))
DropdownMenuSubTrigger.displayName = DropdownMenuPrimitive.SubTrigger.displayName

const DropdownMenuSubContent = React.forwardRef<
 React.ElementRef<typeof DropdownMenuPrimitive.SubContent>,
 React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.SubContent>
>(({ className, ...props }, ref) => (
 <DropdownMenuPrimitive.SubContent
 ref={ref}
 className={cn(
 "z-50 min-w-[8rem] overflow-hidden rounded-none border border-border bg-surface-1 p-1 text-foreground shadow-panel-soft",
 "data-[state=open]:animate-in data-[state=closed]:animate-out",
 "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
 "data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95",
 "data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2",
 "data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
 className
 )}
 {...props}
 />
))
DropdownMenuSubContent.displayName = DropdownMenuPrimitive.SubContent.displayName

const DropdownMenuContent = React.forwardRef<
 React.ElementRef<typeof DropdownMenuPrimitive.Content>,
 React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content>
>(({ className, sideOffset = 6, ...props }, ref) => (
 <DropdownMenuPrimitive.Portal>
 <DropdownMenuPrimitive.Content
 ref={ref}
 sideOffset={sideOffset}
 className={cn(
 "z-50 min-w-[10rem] overflow-hidden rounded-none border border-border",
 "bg-surface-1 p-1 text-foreground",
 "shadow-panel-soft",
 "data-[state=open]:animate-in data-[state=closed]:animate-out",
 "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
 "data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95",
 "data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2",
 "data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
 className
 )}
 {...props}
 />
 </DropdownMenuPrimitive.Portal>
))
DropdownMenuContent.displayName = DropdownMenuPrimitive.Content.displayName

const DropdownMenuItem = React.forwardRef<
 React.ElementRef<typeof DropdownMenuPrimitive.Item>,
 React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item> & {
 inset?: boolean
 }
>(({ className, inset, ...props }, ref) => (
 <DropdownMenuPrimitive.Item
 ref={ref}
 className={cn(
 "relative flex cursor-pointer select-none items-center gap-1.5 rounded-none px-2 py-1.5 text-xs outline-none transition-colors",
 "text-foreground-secondary focus:bg-surface-highlight focus:text-foreground",
 "data-[disabled]:pointer-events-none data-[disabled]:opacity-40",
 inset && "pl-8",
 className
 )}
 {...props}
 />
))
DropdownMenuItem.displayName = DropdownMenuPrimitive.Item.displayName

/**
 * Destructive variant of DropdownMenuItem — red styling for delete/remove actions.
 */
const DropdownMenuDestructiveItem = React.forwardRef<
 React.ElementRef<typeof DropdownMenuPrimitive.Item>,
 React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item>
>(({ className, ...props }, ref) => (
 <DropdownMenuPrimitive.Item
 ref={ref}
 className={cn(
 "relative flex cursor-pointer select-none items-center gap-1.5 rounded-none px-2 py-1.5 text-xs outline-none transition-colors",
 "text-destructive focus:bg-destructive/10 focus:text-destructive",
 "data-[disabled]:pointer-events-none data-[disabled]:opacity-40",
 className
 )}
 {...props}
 />
))
DropdownMenuDestructiveItem.displayName = "DropdownMenuDestructiveItem"

const DropdownMenuCheckboxItem = React.forwardRef<
 React.ElementRef<typeof DropdownMenuPrimitive.CheckboxItem>,
 React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.CheckboxItem>
>(({ className, children, checked, ...props }, ref) => (
 <DropdownMenuPrimitive.CheckboxItem
 ref={ref}
 className={cn(
 "relative flex cursor-pointer select-none items-center gap-1.5 rounded-none px-2 py-1.5 text-xs outline-none transition-colors",
 "text-foreground-secondary focus:bg-surface-highlight focus:text-foreground",
 "data-[disabled]:pointer-events-none data-[disabled]:opacity-40",
 className
 )}
 checked={checked}
 {...props}
 >
 <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
 <DropdownMenuPrimitive.ItemIndicator>
 <Check className="h-4 w-4 text-primary" />
 </DropdownMenuPrimitive.ItemIndicator>
 </span>
 {children}
 </DropdownMenuPrimitive.CheckboxItem>
))
DropdownMenuCheckboxItem.displayName = DropdownMenuPrimitive.CheckboxItem.displayName

const DropdownMenuRadioItem = React.forwardRef<
 React.ElementRef<typeof DropdownMenuPrimitive.RadioItem>,
 React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.RadioItem>
>(({ className, children, ...props }, ref) => (
 <DropdownMenuPrimitive.RadioItem
 ref={ref}
 className={cn(
 "relative flex cursor-pointer select-none items-center gap-1.5 rounded-none px-2 py-1.5 text-xs outline-none transition-colors",
 "text-foreground-secondary focus:bg-surface-highlight focus:text-foreground",
 "data-[disabled]:pointer-events-none data-[disabled]:opacity-40",
 className
 )}
 {...props}
 >
 <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
 <DropdownMenuPrimitive.ItemIndicator>
 <Circle className="h-2 w-2 fill-primary text-primary" />
 </DropdownMenuPrimitive.ItemIndicator>
 </span>
 {children}
 </DropdownMenuPrimitive.RadioItem>
))
DropdownMenuRadioItem.displayName = DropdownMenuPrimitive.RadioItem.displayName

const DropdownMenuLabel = React.forwardRef<
 React.ElementRef<typeof DropdownMenuPrimitive.Label>,
 React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Label> & {
 inset?: boolean
 }
>(({ className, inset, ...props }, ref) => (
 <DropdownMenuPrimitive.Label
 ref={ref}
 className={cn(
 "px-2 py-1.5 text-[10px] font-semibold tracking-tight text-muted-foreground select-none",
 inset && "pl-8",
 className
 )}
 {...props}
 />
))
DropdownMenuLabel.displayName = DropdownMenuPrimitive.Label.displayName

const DropdownMenuSeparator = React.forwardRef<
 React.ElementRef<typeof DropdownMenuPrimitive.Separator>,
 React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Separator>
>(({ className, ...props }, ref) => (
 <DropdownMenuPrimitive.Separator
 ref={ref}
 className={cn("-mx-1 my-1 h-px bg-border", className)}
 {...props}
 />
))
DropdownMenuSeparator.displayName = DropdownMenuPrimitive.Separator.displayName

const DropdownMenuShortcut = ({
 className,
 ...props
}: React.HTMLAttributes<HTMLSpanElement>) => {
 return (
 <span
 className={cn("ml-auto text-[10px] font-mono tracking-tight text-muted-foreground", className)}
 {...props}
 />
 )
}
DropdownMenuShortcut.displayName = "DropdownMenuShortcut"

export {
 DropdownMenu,
 DropdownMenuTrigger,
 DropdownMenuContent,
 DropdownMenuItem,
 DropdownMenuDestructiveItem,
 DropdownMenuCheckboxItem,
 DropdownMenuRadioItem,
 DropdownMenuLabel,
 DropdownMenuSeparator,
 DropdownMenuShortcut,
 DropdownMenuGroup,
 DropdownMenuPortal,
 DropdownMenuSub,
 DropdownMenuSubContent,
 DropdownMenuSubTrigger,
 DropdownMenuRadioGroup,
}
