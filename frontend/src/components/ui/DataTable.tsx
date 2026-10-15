// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Allow feature tables to request compact selection-box geometry.
// REASON  : NAS needs a 16px visual checkbox while retaining the shared accessible interaction target.
// IMPACT  : Shared DataTable selection presentation; the default remains unchanged.
// REF     : NAS-UI-POLISH-2026-09-20

// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Correct server pagination state, footer-cell compatibility, and action labels.
// REASON      : Server-backed tables retained stale page state, custom footers needed valid table structure without breaking existing cell renderers, and icon controls were unnamed.
// RISK        : Shared table behavior changes across authenticated operational screens.
// MITIGATION  : Revert this file; focused DataTable and session contract tests cover the affected behavior.
// TESTING     : Focused Vitest, frontend type-check, and lint still required.
// APPROVAL    : Pending repository review.
// REF         : RADIUS-SESSION-UI-A11Y-2026-09-19
// ============================================================

// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize the shared empty table state for compact enterprise screens.
// REASON  : Zero-result tables used excessive vertical space, scale animation, and decorative inset shadows.
// IMPACT  : Empty table presentation only; sorting, pagination, selection, and action callbacks remain unchanged.
// REF     : RADIUS-SESSIONS-UI-CONSISTENCY-2026-09-18

// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Align shared table row focus treatment with the neutral enterprise action scale.
// REASON  : Table row navigation retained a route-local blue focus ring after the shared action migration.
// IMPACT  : Keyboard focus presentation only; sorting, selection, pagination, and action callbacks remain unchanged.
// REF     : UI-UX-NAS-BASELINE-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route Tabler icon imports through the application icon registry.
// REASON  : Keep the external icon package behind one frontend-owned boundary.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize shared table surfaces, density, and interaction states.
// REASON  : Data tables mixed legacy hardcoded surfaces, heavy transitions, and inconsistent control sizing.
// IMPACT  : Shared DataTable presentation only; sorting, pagination, selection, and data contracts remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Move the table create action to the shared neutral action token.
// REASON  : The table-level create control bypassed the Button contract with the legacy blue primary token.
// IMPACT  : DataTable create action presentation and keyboard semantics only; callbacks and data behavior remain unchanged.
// REF     : UI-ACTION-TOKEN-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Keep sortable header indicators at a stable size.
// REASON  : Sort state should communicate through opacity and color without resizing the table header.
// IMPACT  : Sort indicator presentation only; sorting, pagination, selection, and data contracts remain unchanged.
// REF     : UI-INTERACTION-STABILITY-2026-09-17

// [2026-07-05] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE : Added customizable 'createLabel' prop to DataTable component, defaulting to "Add Node".
// REASON : Resolves a critical visual bug where all data tables with onCreate prop hardcoded the label to "Add Node" (e.g. users page, assets page, internet plans page).
// IMPACT : All DataTables across the system can now render page-specific create action labels.
// REF : none

// [2026-05-17] engineer@sistem.id
// CHANGE : Re-routed empty state illustration to render inline within a high-density 10-row grid layout.
// REASON : Satisfy user request ("kalau emang gak ada data jadi berasa harus ngisi gitu dan zebra strip hanya untuk data terisi") to maintain constant NOC structural density.
// IMPACT : DataTable rendering lifecycle when empty.
// REF : NOC-EMPTY-GRID-PROMPT

// [2026-05-04] Antigravity
// CHANGE : Added optional 'id' property to Column interface and ensured structural grid integrity
// REASON : Supporting explicit column identification and resolving 'div-heavy' visual inconsistency
// IMPACT : All DataTables across the system; improves architectural clarity and alignment
// REF : NOC-UI-TABLE-STRUCT

import React, { useState, useEffect } from 'react';
import {
 flexRender,
 getCoreRowModel,
 getSortedRowModel,
 getFilteredRowModel,
 getPaginationRowModel,
 useReactTable,
 type SortingState,
 type RowSelectionState,
 type ColumnDef,
 type HeaderContext,
 type CellContext,
 type Table,
} from '@tanstack/react-table';
import {
 IconChevronLeft as ChevronLeft,
 IconChevronRight as ChevronRight,
 IconSearch as Search,
 IconPlus as Plus,
 IconRefresh as Refresh,
 IconArrowUp as ArrowUp,
 IconArrowDown as ArrowDown,
 IconFileX as FileX2,
 IconTrash as Trash2,
 IconPencil as Pencil,
 IconArrowsSort as ArrowsSort
} from '@/lib/icons';
import { Input } from './Input';
import { Checkbox } from './Checkbox';
import { cn } from '@/lib/utils';
import { formatOperationalNumber } from '@/lib/formatters';

const operationalSelectionBox = 'border border-muted-foreground bg-surface-0 shadow-none peer-checked:border-foreground peer-checked:bg-foreground peer-aria-[checked=mixed]:border-foreground peer-aria-[checked=mixed]:bg-foreground';
const operationalStickyEdge = 'shadow-[-1px_0_0_var(--color-border-strong),-8px_0_12px_-10px_rgba(0,0,0,0.65)]';

export interface Column<T> {
 header: string;
 accessorKey?: keyof T;
 cell?: (item: T) => React.ReactNode;
 sortable?: boolean;
 width?: string;
 size?: number;
 className?: string;
 align?: 'left' | 'center' | 'right';
 id?: string;
 columns?: Column<T>[];
}

export interface DataTableProps<T> {
 data: T[];
 columns: Column<T>[];
 onEdit?: (item: T) => void;
 onDelete?: (item: T) => void;
 onCreate?: () => void;
 onRefresh?: () => void;
 title?: React.ReactNode;
 loading?: boolean;
 enableSearch?: boolean;
 searchPlaceholder?: string;
 searchComponent?: React.ReactNode;
 emptyIcon?: React.ReactNode;
 emptyTitle?: string;
 emptyDescription?: string;
 emptyAction?: React.ReactNode;
 totalCount?: number;
 page?: number;
 pageSize?: number;
 onPageChange?: (page: number) => void;
 clientSidePagination?: boolean;
 stickyHeader?: boolean;
 enableRowSelection?: boolean;
 selectionSize?: 'sm' | 'md' | 'lg';
 selectionBoxClassName?: string;
 onSelectionChange?: (selectedItems: T[]) => void;
 _selectedRows?: T[];
 density?: 'compact' | 'normal' | 'relaxed';
 actions?: (item: T) => React.ReactNode;
 hidePagination?: boolean;
 borderless?: boolean;
 rowClassName?: string | ((item: T) => string);
 footer?: React.ReactNode | ((table: Table<T>) => React.ReactNode);
 footerOutside?: boolean;
 minRows?: number;
 zebra?: boolean;
 createLabel?: string;
 tableLayout?: 'auto' | 'fixed';
 actionsWidth?: number;
 preservePageOnRefresh?: boolean;
 stickyActions?: boolean;
 variant?: 'default' | 'operational';
 proportionalColumns?: boolean;
}

export function DataTable<T extends { id: number | string }>({
 data,
 columns,
 onEdit,
 onDelete,
 onCreate,
 onRefresh,
 title,
 loading = false,
 enableSearch = false,
 searchPlaceholder = "Search infrastructure...",
 searchComponent,
 emptyIcon,
 emptyTitle = "No Results Found",
 emptyDescription = "System criteria returned zero results for this segment.",
 emptyAction,
 totalCount,
 page = 1,
 pageSize = 20,
 onPageChange,
 clientSidePagination = false,
 stickyHeader = true,
 enableRowSelection = false,
 selectionSize = 'lg',
 selectionBoxClassName,
 onSelectionChange,
 _selectedRows,
 density = 'compact',
 actions,
 hidePagination = false,
 borderless = false,
 rowClassName,
 footer,
 footerOutside = false,
 minRows = 10,
 zebra = true,
 createLabel = "Add Node",
 tableLayout = 'auto',
 actionsWidth = 110,
 preservePageOnRefresh = false,
 stickyActions = false,
 variant = 'default',
 proportionalColumns = false,
}: DataTableProps<T>) {
 const [sorting, setSorting] = useState<SortingState>([]);
 const [globalFilter, setGlobalFilter] = useState('');
 const [rowSelection, setRowSelection] = React.useState<RowSelectionState>(() =>
 Object.fromEntries((_selectedRows ?? []).map((row) => [String(row.id), true])),
 );
 const scrollPanel = React.useRef<HTMLDivElement>(null);
 const [scrollState, setScrollState] = useState({ overflow: false, left: false, right: false, width: 0 });
 useEffect(() => {
  const panel = scrollPanel.current;
  if (!panel || variant !== 'operational') return;
  const update = () => {
   const maximum = panel.scrollWidth - panel.clientWidth;
   const minimum = panel.firstElementChild ? getComputedStyle(panel.firstElementChild).minWidth : '';
   const width = Math.max(panel.clientWidth, minimum.endsWith('px') ? Number.parseFloat(minimum) : 0);
   const next = { overflow: maximum > 1, left: panel.scrollLeft > 1, right: panel.scrollLeft < maximum - 1, width };
   setScrollState(current => current.overflow === next.overflow && current.left === next.left && current.right === next.right && current.width === next.width ? current : next);
  };
  update();
  panel.addEventListener('scroll', update, { passive: true });
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
  observer?.observe(panel);if (panel.firstElementChild) observer?.observe(panel.firstElementChild);
  return () => { panel.removeEventListener('scroll', update);observer?.disconnect(); };
 }, [variant, data, columns, loading, actionsWidth, proportionalColumns]);
 // [DATE: 2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Synchronize TanStack rowSelection with the parent-controlled selected rows.
 // REASON  : Clearing NAS bulk selection previously left stale checked rows in the table.
 // IMPACT  : Shared DataTable controlled selection behavior.
 // REF     : NAS-DATATABLE-CONTROLLED-SELECTION-2026-07-20
 useEffect(() => {
  if (_selectedRows === undefined) return;
  const nextSelection = Object.fromEntries(_selectedRows.map((row) => [String(row.id), true]));
  setRowSelection((current) => {
   const currentKeys = Object.keys(current).filter((key) => current[key]).sort().join(',');
   const nextKeys = Object.keys(nextSelection).sort().join(',');
   return currentKeys === nextKeys ? current : nextSelection;
  });
 }, [_selectedRows]);

 // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Prune selected row IDs that are absent from the current table data.
 // REASON  : Filter, hierarchy collapse, and refetch could leave invisible rows eligible for destructive bulk actions.
 // IMPACT  : Shared DataTable selection lifecycle and NAS bulk-action safety.
 // REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
 useEffect(() => {
  const currentDataIds = new Set(data.map((row) => String(row.id)));
  setRowSelection((current) => {
   const nextEntries = Object.entries(current).filter(([id, selected]) => selected && currentDataIds.has(id));
   return nextEntries.length === Object.keys(current).length ? current : Object.fromEntries(nextEntries);
  });
 }, [data]);

  const isClientSide = clientSidePagination || (!onPageChange && totalCount === undefined);
  const [pagination, setPagination] = React.useState({
  pageIndex: isClientSide ? 0 : page - 1,
  pageSize: pageSize,
  });

  // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Synchronize controlled page-size changes in client-side and server-side table modes.
  // REASON  : Async NAS inventory growth retained the initial one-row page size and hid four loaded devices.
  // IMPACT  : Shared DataTable pagination state; operator-selected page sizes remain internal until the prop changes.
  // REF     : NAS-DATATABLE-PAGE-SIZE-SYNC-2026-09-20
  useEffect(() => {
   setPagination((current) => {
    const next = isClientSide
     ? { pageIndex: current.pageSize === pageSize ? current.pageIndex : 0, pageSize }
     : { pageIndex: Math.max(0, page - 1), pageSize };
    return current.pageIndex === next.pageIndex && current.pageSize === next.pageSize ? current : next;
   });
  }, [isClientSide, page, pageSize]);

 const tableColumns = React.useMemo<ColumnDef<T>[]>(() => {
 const mapColumn = (col: Column<T>): ColumnDef<T> => {
 const columnDef: ColumnDef<T> = {
 id: col.id || (col.accessorKey as string) || col.header,
 ...(col.accessorKey ? { accessorKey: col.accessorKey as string } : {}),
 ...(col.size ? { size: col.size } : {}),
 header: ({ column }: HeaderContext<T, unknown>) => {
 const isSorted = column.getIsSorted?.() || false;
 const alignment = col.align === 'right' ? "justify-end" : col.align === 'center' ? "justify-center" : "justify-start";
 const content = (
 <>
 <span className={cn(
 "text-xs font-semibold tracking-normal transition-colors",
 isSorted ? (variant === 'operational' ? 'text-foreground' : "text-primary") : "text-muted-foreground group-hover:text-foreground"
 )}>
 {col.header}
 </span>
 {col.sortable && (
 <span className={cn(
  "transition-opacity duration-300",
  isSorted ? "opacity-100" : "opacity-40"
 )} aria-hidden="true">
 {isSorted === 'asc' && <ArrowUp className={cn('h-3 w-3',variant==='operational'?'text-foreground':'text-primary')} />}
 {isSorted === 'desc' && <ArrowDown className={cn('h-3 w-3',variant==='operational'?'text-foreground':'text-primary')} />}
 {!isSorted && <ArrowsSort className="w-3 h-3 text-muted-foreground" />}
 </span>
 )}
 </>
 );

 if (!col.sortable) {
  return <div className={cn("flex items-center gap-2 transition-colors group py-1", alignment)}>{content}</div>;
 }

 // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Render sortable headers as native keyboard-operable buttons.
 // REASON  : Mouse-only div handlers exposed neither keyboard activation nor a named control to assistive technology.
 // IMPACT  : Shared DataTable sorting interaction and WCAG 2.1.1/4.1.2 compliance.
 // REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
 return (
  <button
   type="button"
   className={cn(
     "group flex w-full items-center gap-2 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    alignment,
   )}
   aria-label={`Sort by ${col.header}`}
   onClick={() => {
    const current = column.getIsSorted();
    if (!current) column.toggleSorting(false);
    else if (current === 'asc') column.toggleSorting(true);
    else column.clearSorting();
   }}
  >
   {content}
  </button>
 );
 },
 cell: ({ row }: CellContext<T, unknown>) => {
 const cellContent = col.cell ? col.cell(row.original) : (col.accessorKey ? ((row.original as Record<string, unknown>)[col.accessorKey as string] ?? (variant==='operational'?'—':'-')) : (variant==='operational'?'—':'-'));
 
 if (col.cell) {
 return cellContent as React.ReactElement;
 }
 
 return (
 <div className={cn(
 "transition-colors duration-200 text-xs font-medium text-foreground-secondary",
 isClientSide && "text-xs"
 )}>
  {typeof cellContent === 'number' ? variant==='operational'?formatOperationalNumber(cellContent,3):cellContent.toFixed(2) : String(cellContent)}
 </div>
 );
 },
 enableSorting: col.sortable,
 meta: {
 className: col.className,
 align: col.align
 }
 };

 if (col.columns) {
 return {
 ...columnDef,
 columns: col.columns.map(mapColumn)
 };
 }

 return columnDef;
 };

 const baseCols: ColumnDef<T>[] = [];

 if (enableRowSelection) {
 baseCols.push({
 id: 'select',
 header: ({ table }) => (
 <div className={tableLayout === 'fixed' ? 'flex items-center justify-center' : 'px-1'}>
 <Checkbox
 checked={table.getIsAllPageRowsSelected()}
 indeterminate={variant === 'operational' && table.getIsSomePageRowsSelected() && !table.getIsAllPageRowsSelected()}
 onCheckedChange={(val) => table.toggleAllPageRowsSelected(val)}
 aria-label="Select all rows on this page"
 size={selectionSize}
 className={cn('min-h-6 min-w-6', tableLayout === 'fixed' && 'items-center justify-center')}
 boxClassName={variant === 'operational' ? cn(selectionBoxClassName, operationalSelectionBox) : cn("border-zinc-500/70 bg-zinc-950/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] peer-checked:border-primary peer-checked:bg-primary", selectionBoxClassName)}
 checkClassName={variant === 'operational' ? 'text-background' : undefined}
 />
 </div>
 ),
 cell: ({ row }) => (
 <div className="flex items-center justify-center">
 <Checkbox
 checked={row.getIsSelected()}
 disabled={!row.getCanSelect()}
 onCheckedChange={(val) => row.toggleSelected(val)}
 aria-label={`Select row ${row.id}`}
 size={selectionSize}
 className={cn('min-h-6 min-w-6', tableLayout === 'fixed' && 'items-center justify-center')}
 boxClassName={variant === 'operational' ? cn(selectionBoxClassName, operationalSelectionBox) : cn("border-zinc-500/70 bg-zinc-950/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] peer-checked:border-primary peer-checked:bg-primary", selectionBoxClassName)}
 checkClassName={variant === 'operational' ? 'text-background' : undefined}
 />
 </div>
 ),
 enableSorting: false,
 size: tableLayout === 'fixed' ? 56 : selectionSize === 'sm' ? 32 : 40,
 });
 }

 baseCols.push(...columns.map(mapColumn));

 // [2026-05-17] engineer@sistem.id
 // CHANGE : Standardized Actions column width (110) and added explicit right alignment metadata.
 // REASON : Resolves layout misalignment where action icons were squeezed and the cell alignment fell back to left-aligned.
 // IMPACT : All DataTables rendering action buttons; ensures pixel-perfect column sizing.
 // REF : CNIAP-UI-TABLE-ALIGN
 if (actions || onEdit || onDelete) {
 baseCols.push({
 id: 'actions',
 // [2026-05-17] engineer@sistem.id
 // CHANGE : Standardized Action column header to match exactly the style of all other headers.
 // REASON : User requested the Action text to match the other table headers exactly, removing visual padding offsets and aligning structure.
 // IMPACT : Action column header styling and layout.
 // REF : CNIAP-UI-TABLE-ALIGN-POLISH
 header: () => (
 <div className="flex items-center justify-center gap-2 transition-colors group py-1">
 <span className="text-xs font-semibold tracking-normal text-muted-foreground group-hover:text-foreground transition-colors">
 Action
 </span>
 </div>
 ),
 cell: ({ row }) => (
 <div className="flex items-center justify-center gap-1.5 px-1">
 {actions ? actions(row.original) : (
 <div className="flex items-center gap-1 opacity-40 group-hover:opacity-100 transition-opacity">
  {onEdit && (
  <button
  type="button"
  onClick={() => onEdit(row.original)}
  aria-label={`Edit row ${String(row.original.id)}`}
  className="h-8 w-8 flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
 >
 <Pencil className="w-3.5 h-3.5" />
 </button>
 )}
  {onDelete && (
  <button
  type="button"
  onClick={() => onDelete(row.original)}
  aria-label={`Delete row ${String(row.original.id)}`}
  className="h-8 w-8 flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
 >
 <Trash2 className="w-3.5 h-3.5" />
 </button>
 )}
 </div>
 )}
 </div>
 ),
  size: actionsWidth,
 meta: {
 align: 'center'
 }
 });
 }

 return baseCols;
  }, [columns, onEdit, onDelete, enableRowSelection, selectionSize, selectionBoxClassName, actions, actionsWidth, tableLayout, isClientSide, variant]);

 // eslint-disable-next-line react-hooks/incompatible-library
 const table = useReactTable({
 data,
 columns: tableColumns,
 state: {
 sorting,
 globalFilter,
 rowSelection,
 pagination,
 },
 onPaginationChange: setPagination,
 getRowId: (row) => String(row.id),
 onSortingChange: setSorting,
 onGlobalFilterChange: setGlobalFilter,
 onRowSelectionChange: setRowSelection,
 getCoreRowModel: getCoreRowModel(),
 getSortedRowModel: getSortedRowModel(),
 getFilteredRowModel: getFilteredRowModel(),
 getPaginationRowModel: isClientSide ? getPaginationRowModel() : undefined,
  manualPagination: !isClientSide,
  autoResetPageIndex: preservePageOnRefresh ? false : undefined,
 // [2026-05-19] engineer@sistem.id
 // CHANGE : Changed pageCount default override fallback from -1 to undefined for client-side mode.
 // REASON : Passing -1 explicitly overrides TanStack's internally calculated pageCount, causing table.getPageCount() to return -1 and hiding all page navigation controls that rely on pageCount > 1.
 // IMPACT : All DataTables utilizing client-side pagination (like RADIUS User/NAS tables).
 // REF : none
  pageCount: !isClientSide && totalCount !== undefined ? Math.ceil(totalCount / pageSize) : undefined,
 enableRowSelection: enableRowSelection,
  });

  useEffect(() => {
    if (!preservePageOnRefresh || !isClientSide) return;
    const maximum = Math.max(0, table.getPageCount() - 1);
    setPagination(current => current.pageIndex > maximum ? { ...current, pageIndex: maximum } : current);
  }, [data, table, isClientSide, preservePageOnRefresh]);

 // [2026-05-10] engineer@sistem.id
 // CHANGE : Hardened selection change effect with deep comparison and stable ref.
 // REASON : Prevents "Maximum update depth exceeded" when onSelectionChange triggers parent re-renders.
 // IMPACT : Selection performance and stability.
 const lastSelectionRef = React.useRef<string>("");
 
 useEffect(() => {
 if (!onSelectionChange) return;
 
 const selectedRows = table.getSelectedRowModel().rows;
 const currentIds = selectedRows.map(r => r.id).sort().join(",");
 
 if (currentIds !== lastSelectionRef.current) {
 lastSelectionRef.current = currentIds;
 const selectedItems = selectedRows.map(row => row.original);
 onSelectionChange(selectedItems);
 }
 }, [rowSelection, table, onSelectionChange]);

 const handlePageChange = (newPageIdx: number) => {
 if (onPageChange) {
 onPageChange(newPageIdx + 1);
  } else if (isClientSide) {
  table.setPageIndex(newPageIdx);
  }
  };

  const footerContent = footer
    ? typeof footer === 'function'
      ? footer(table)
      : footer
    : null;
  const footerIsTableCell = React.isValidElement(footerContent) && footerContent.type === 'td';

  return (
 <div className="flex flex-col gap-3">
 {(title || onRefresh || onCreate) && (
 <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 px-1">
 <div className="flex flex-col gap-1">
 {title && <div className="text-sm font-semibold text-foreground-secondary">{title}</div>}
 </div>

 <div className="flex items-center gap-1.5">
 {onRefresh && (
 <button
  type="button"
 onClick={onRefresh}
 className="h-9 px-3 bg-surface-1 border border-border text-muted-foreground hover:text-primary hover:border-primary/40 transition-colors text-xs font-semibold tracking-tight flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
 disabled={loading}
 >
 <Refresh className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
 <span>Sync</span>
 </button>
 )}
 {onCreate && (
 <button
  type="button"
 onClick={onCreate}
 className="h-9 border border-border-strong bg-action-primary px-4 text-xs font-semibold tracking-tight text-action-primary-foreground transition-colors hover:bg-action-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
 >
 <Plus className="w-3.5 h-3.5 mr-2 inline" />
 {createLabel}
 </button>
 )}
 </div>
 </div>
 )}

 {(enableSearch || searchComponent) && (
 <div className="flex flex-col sm:flex-row gap-3 items-center">
 {enableSearch && (
 <div className="relative flex-1 w-full sm:max-w-md group">
 <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground group-focus-within:text-primary transition-colors" />
 <Input
 value={globalFilter ?? ''}
 onChange={(e) => setGlobalFilter(e.target.value)}
 placeholder={searchPlaceholder}
 className="pl-10 bg-surface-1 border-border focus:border-primary/40 transition-colors h-9 text-xs font-medium tracking-tight rounded-none placeholder:text-muted-foreground"
 />
 </div>
 )}
 {searchComponent && <div className="flex-1">{searchComponent}</div>}
 </div>
 )}

 <div data-testid="data-table" data-ui-contract="data-table" data-table-variant={variant} className={cn(
 "w-full rounded-none bg-surface-0 overflow-hidden flex flex-col shadow-none border-t border-border",
 !borderless && "border-x border-b border-border"
 )}>
  <div ref={scrollPanel} data-ui-contract="table-scroll-region" role={variant === 'operational' && scrollState.overflow ? 'region' : undefined} aria-label={variant === 'operational' && scrollState.overflow ? 'Scrollable table columns' : undefined} tabIndex={variant === 'operational' && scrollState.overflow ? 0 : undefined} className="w-full overflow-x-auto custom-scrollbar relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
 {/* [2026-05-17] engineer@sistem.id
 CHANGE : Upgraded table width to use both w-full and min-w-full.
 REASON : Solves the horizontal clipping bug where table row background colors (zebra striping) cut off at the viewport boundary when columns overflowed.
 IMPACT : DataTable.tsx responsive layout and background spanning
 REF : NOC-TABLE-CLIPPING-FIX */}
 <table className="w-full min-w-full text-sm text-left border-collapse" style={{ tableLayout, width: proportionalColumns && tableLayout === 'fixed' && scrollState.width > 0 ? scrollState.width : undefined }}>
 {proportionalColumns && tableLayout === 'fixed' && (() => {
  const visible = table.getVisibleLeafColumns();
  const fixed = visible.filter(column => column.id === 'select' || column.id === 'actions').reduce((sum, column) => sum + column.getSize(), 0);
  const total = visible.filter(column => column.id !== 'select' && column.id !== 'actions').reduce((sum, column) => sum + column.getSize(), 0);
  return <colgroup>{visible.map(column => <col key={column.id} data-column-id={column.id} style={{ width: column.id === 'select' || column.id === 'actions' || scrollState.width === 0 ? column.getSize() : Math.max(0, scrollState.width - fixed) * column.getSize() / total }} />)}</colgroup>;
 })()}
 <thead className={cn(
 "bg-surface-1 border-b border-border",
 stickyHeader && "sticky top-0 z-10"
 )}>
 {/* [2026-05-17] engineer@sistem.id
 CHANGE : Implemented robust isPlaceholder skipping that accounts for root columns in nested headers.
 REASON : Root columns have their actual headers placed at the bottom row by TanStack Table, but must start rendering at the top row with rowSpan=2. Skipping them only in lower rows ensures clean spanning and resolves top-row blank box gaps.
 IMPACT : DataTable header row grid layout and column alignment.
 REF : CNIAP-UI-TABLE-ROWSPAN-FIX */}
 {table.getHeaderGroups().map(headerGroup => (
 <tr key={headerGroup.id}>
 {headerGroup.headers.map(header => {
 // Skip placeholder cells in lower rows to allow higher cells to span down.
 const isRootColumn = !header.column.parent;
 const isPlaceholder = header.isPlaceholder || (isRootColumn && headerGroup.depth > 0);
 if (isPlaceholder && headerGroup.depth > 0) {
 return null;
 }

 const meta = header.column.columnDef.meta as { className?: string; align?: string };
 
 // Detect if this is a leaf column (like select, actions, or sub-columns)
 const isLeaf = !header.column.columns || header.column.columns.length === 0;
 const rowSpan = isLeaf ? table.getHeaderGroups().length - headerGroup.depth : 1;
 const headerContent = flexRender(header.column.columnDef.header, header.getContext());
 
 // [2026-05-17] engineer@sistem.id
 // CHANGE : Restricted explicit style width on headers to leaf columns only and added explicit width: 100% for w-full columns.
 // REASON : Prevented grouped headers in multi-header tables from rendering with fixed pixel widths in Row 0, and guarantees that w-full columns (e.g. Identity) are assigned style width: 100% in the DOM, forcing layout engine horizontal stretching.
 // IMPACT : DataTable header sizing and stretching.
 // REF : CNIAP-UI-TABLE-STYLE-STRETCH
 const shouldStretch = meta?.className?.includes('w-full');
 const widthStyle = shouldStretch ? '100%' : (isLeaf && header.getSize() !== 150 ? header.getSize() : undefined);
 
 return (
 <th
 key={header.id}
 colSpan={header.colSpan}
 rowSpan={rowSpan}
 className={cn(
 header.id === 'select' ? 'px-3' : 'px-4',
 // [2026-05-17] engineer@sistem.id
 // CHANGE : Standardized vertical alignment for multi-row spanning headers.
 // REASON : Aligns spanning leaf headers (like select checkbox and Action text) to the bottom row, matching all other leaf headers perfectly.
 // IMPACT : DataTable column alignment.
 rowSpan > 1 ? (density === 'compact' ? 'pb-2.5 pt-4' : density === 'relaxed' ? 'pb-6 pt-8' : 'pb-4 pt-6') : (density === 'compact' ? 'py-2.5' : density === 'relaxed' ? 'py-6' : 'py-4'),
 'whitespace-nowrap border-r border-border/40 last:border-r-0 bg-surface-1',
 rowSpan > 1 ? 'align-bottom' : 'align-middle',
 meta?.align === 'right' ? 'text-right' : meta?.align === 'center' ? 'text-center' : 'text-left',
 meta?.className,
  stickyActions && header.column.id === 'actions' && 'sticky right-0 z-20',
  variant === 'operational' && stickyActions && header.column.id === 'actions' && operationalStickyEdge
 )}
  style={{ width: proportionalColumns && tableLayout === 'fixed' ? undefined : widthStyle }}
 aria-sort={
  header.column.getCanSort()
   ? header.column.getIsSorted() === 'asc'
    ? 'ascending'
    : header.column.getIsSorted() === 'desc'
     ? 'descending'
     : 'none'
   : undefined
 }
 >
 {headerContent}
 </th>
 );
 })}
 </tr>
 ))}
 </thead>
 <tbody className="divide-y divide-border/20 bg-surface-0/40">
 {loading ? (
 Array.from({ length: variant==='operational'?Math.max(minRows,6):10 }).map((_, i) => (
 <tr key={i} data-table-placeholder="loading" className={cn('border-b border-border/10',variant==='operational'&&'h-[72px]',variant==='operational'&&typeof rowClassName==='string'&&rowClassName)}>
 {table.getVisibleFlatColumns().map((column, j) => (
 <td key={j} className={cn(
 "px-4",
 density === 'compact' ? 'py-2' : density === 'relaxed' ? 'py-6' : 'py-4',
  stickyActions && column.id === 'actions' && 'sticky right-0 z-[1] bg-surface-0',
  variant === 'operational' && stickyActions && column.id === 'actions' && operationalStickyEdge
 )}>
 <div className={cn('h-3 w-full animate-pulse rounded-none',variant==='operational'?'bg-surface-2':'bg-surface-1/40')} />
 </td>
 ))}
 </tr>
 ))
 ) : table.getRowModel().rows.length === 0 && (minRows === 0 || variant==='operational') ? (
 <tr data-table-placeholder="empty">
 <td colSpan={table.getVisibleFlatColumns().length} className="bg-surface-0/20" style={variant==='operational'?{height:Math.max(minRows,3)*72}:undefined}>
  <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
  <div className="flex h-10 w-10 items-center justify-center border border-border bg-surface-2 text-muted-foreground">
  {emptyIcon || <FileX2 size={24} strokeWidth={1.5} />}
  </div>
  <div className="flex flex-col items-center gap-1 text-center">
  <div className="text-sm font-semibold text-foreground-secondary">{emptyTitle}</div>
  <div className="max-w-sm text-xs font-medium text-muted-foreground">{emptyDescription}</div>
 {emptyAction && (
 <div className="mt-3">{emptyAction}</div>
 )}
 </div>
 </div>
 </td>
 </tr>
 ) : (
 table.getRowModel().rows.map((row, idx) => (
 <tr
 key={row.id}
 className={cn(
 "group transition-colors duration-150 border-b border-border/30 last:border-0",
 variant==='operational'&&'h-[72px]',
 // [2026-05-17] engineer@sistem.id
 // CHANGE : Standardized alternating zebra striping colors to solid, non-transparent premium deep grays (#121214 and #19191d).
 // REASON : Transparent opacities (/65 and /45) caused color bleeding, visual splitting across columns, and disjointed gaps between real data and empty filler rows.
 // IMPACT : DataTable.tsx row rendering and zebra consistency
 // REF : NOC-ZEBRA-UNIFICATION
 zebra && idx % 2 === 0 ? "bg-surface-1" : "bg-surface-2",
 row.getIsSelected() ? (stickyActions ? 'bg-[color-mix(in_srgb,var(--color-primary)_10%,var(--color-surface-0))]' : "bg-primary/10") : "hover:bg-surface-highlight",
  typeof rowClassName === 'function' ? rowClassName(row.original) : rowClassName,
  variant === 'operational' && stickyActions && 'transition-none'
 )}
 >
 {row.getVisibleCells().map((cell, i) => {
 const meta = cell.column.columnDef.meta as { className?: string; align?: string };
 const shouldStretch = meta?.className?.includes('w-full');
 return (
 <td
 key={cell.id}
 className={cn(
 cell.column.id === 'select' ? 'px-3' : 'px-4',
 density === 'compact' ? 'py-2' : density === 'relaxed' ? 'py-6' : 'py-4',
 // [2026-05-17] engineer@sistem.id
 // CHANGE : Replaced last:border-0 with last:border-r-0 to guarantee clean edge removal.
 // REASON : Ensures that the right border of the final column (actions) is fully neutralized in all layout engines.
 // IMPACT : DataTable rightmost column rendering.
 'align-middle relative transition-colors border-r border-border/10 last:border-r-0',
 meta?.align === 'right' ? 'text-right' : meta?.align === 'center' ? 'text-center' : 'text-left',
 meta?.className,
  stickyActions && cell.column.id === 'actions' && 'sticky right-0 z-[1] transition-none',
  stickyActions && cell.column.id === 'actions' && (variant !== 'operational' ? 'bg-inherit' : row.getIsSelected() ? 'bg-[color-mix(in_srgb,var(--color-primary)_10%,var(--color-surface-0))]' : zebra && idx % 2 === 0 ? 'bg-surface-1 group-hover:bg-surface-highlight' : 'bg-surface-2 group-hover:bg-surface-highlight'),
  variant === 'operational' && stickyActions && cell.column.id === 'actions' && operationalStickyEdge
 )}
  style={{ width: proportionalColumns && tableLayout === 'fixed' ? undefined : shouldStretch ? '100%' : (cell.column.getSize() !== 150 ? cell.column.getSize() : undefined) }}
 >
 {i === 0 && row.getIsSelected() && (
 <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-primary shadow-[0_0_8px_rgba(0,111,255,0.6)]" />
 )}
 {flexRender(cell.column.columnDef.cell, cell.getContext())}
 </td>
 );
 })}
 </tr>
 ))
 )}

 {/* Fill empty rows to maintain consistent height */}
 {/* Fill empty rows to maintain consistent height */}
 {!loading && table.getRowModel().rows.length < minRows && !(variant==='operational'&&table.getRowModel().rows.length===0) && (
 Array.from({ length: minRows - table.getRowModel().rows.length }).map((_, i) => {
 const isFirstEmpty = i === 0 && table.getRowModel().rows.length === 0;

 if (isFirstEmpty) {
 return (
 <tr key="empty-prompt" className="border-b border-border/30 bg-surface-0 transition-colors group/prompt">
 <td colSpan={table.getVisibleFlatColumns().length} className="px-4 py-5 align-middle">
 {/* [2026-05-18] engineer@sistem.id
 CHANGE : Changed empty state from left-right split to full-center layout.
 REASON : justify-between caused icon+text to stick left and action button to float right — looked misaligned.
 IMPACT : DataTable empty state row visual alignment.
 REF : NAS-EMPTY-STATE-CENTER */}
  <div className="flex flex-col items-center justify-center gap-3 py-6 text-center">
  <div className="flex h-8 w-8 items-center justify-center border border-border bg-surface-2 text-muted-foreground">
  {emptyIcon || <FileX2 size={16} />}
  </div>
  <div className="flex flex-col items-center gap-1 text-center">
  <span className="text-xs font-semibold text-foreground-secondary">{emptyTitle}</span>
  <span className="mt-0.5 text-xs font-medium text-muted-foreground">{emptyDescription}</span>
 </div>
 {emptyAction && (
 <div className="mt-1">
 {emptyAction}
 </div>
 )}
 </div>
 </td>
 </tr>
 );
 }

 return (
 <tr key={`empty-${i}`} data-table-placeholder="filler" className={cn(
 "border-b border-border/30 last:border-0",
 // [2026-05-17] engineer@sistem.id
 // CHANGE : Configured solid dark background (#0c0c0e) for empty filler rows.
 // REASON : Ensures zebra striping is only active on actual rows that contain data, avoiding visual clutter on empty space.
 // IMPACT : DataTable.tsx empty row styling
 // REF : none
  "bg-surface-0",
  variant==='operational'&&'h-[72px]',variant==='operational'&&typeof rowClassName==='string'&&rowClassName
 )}>
 {/* [2026-05-17] engineer@sistem.id
 CHANGE : Aligned empty filler cells with the exact same width styles, borders, and column-specific padding as real cells.
 REASON : Prevented empty cells with no content from collapsing to minimum padding width (32px), which caused empty rows to misalign under wide header columns and spawned the blank black gap strip on the right side of empty spaces.
 IMPACT : DataTable.tsx empty filler rows pixel-perfect layout and horizontal alignment.
 REF : CNIAP-UI-TABLE-EMPTY-ALIGN-STRETCH */}
 {table.getVisibleFlatColumns().map((column, j) => {
 const meta = column.columnDef.meta as { className?: string; align?: string } | undefined;
 const shouldStretch = meta?.className?.includes('w-full');
 const widthStyle = shouldStretch ? '100%' : (column.getSize() !== 150 ? column.getSize() : undefined);
 return (
 <td
 key={j}
 className={cn(
 column.id === 'select' ? 'px-3' : 'px-4',
 density === 'compact' ? 'py-2.5' : density === 'relaxed' ? 'py-6' : 'py-4',
 'align-middle relative border-r border-border/10 last:border-r-0',
  stickyActions && column.id === 'actions' && 'sticky right-0 z-[1] bg-inherit',
  variant === 'operational' && stickyActions && column.id === 'actions' && operationalStickyEdge
 )}
  style={{ width: proportionalColumns && tableLayout === 'fixed' ? undefined : widthStyle }}
 >
 <div className="h-4" />
 </td>
 );
 })}
 </tr>
 );
 })
 )}

  </tbody>
   {footer && !footerOutside && (
   <tfoot className="bg-surface-1 border-t border-border sticky bottom-0 z-10">
   <tr>
   {footerIsTableCell ? footerContent : (
    <td colSpan={table.getVisibleFlatColumns().length} className="p-0">
    {footerContent}
    </td>
   )}
   </tr>
   </tfoot>
  )}
 </table>
 </div>

  {footer && footerOutside && (
   <React.Fragment>
   {variant === 'operational' && scrollState.overflow && <div data-ui-contract="table-scroll-controls" className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-1 px-4 py-2 text-[11px] text-muted-foreground">
    <span>{scrollState.right ? 'More columns to the right' : 'End of table columns'} · scroll or use the arrows</span>
    <div className="flex items-center gap-1">{([-1, 1] as const).map(direction => <button key={direction} type="button" aria-label={`Scroll table ${direction < 0 ? 'left' : 'right'}`} disabled={direction < 0 ? !scrollState.left : !scrollState.right} onClick={() => scrollPanel.current?.scrollBy({ left: direction * Math.max(240, scrollPanel.current.clientWidth * 0.75), behavior: 'smooth' })} className="flex h-8 w-8 items-center justify-center border border-border text-foreground transition-colors hover:bg-surface-highlight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40">{direction < 0 ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}</button>)}</div>
   </div>}
  <div data-ui-contract={variant==='operational'?'operational-table-footer':undefined} className="border-t border-border bg-surface-1 px-4 py-3">
   {footerIsTableCell ? (footerContent as React.ReactElement<{ children?: React.ReactNode }>).props.children : footerContent}
   </div>
   </React.Fragment>
 )}

 {!hidePagination && !footer && (
 <div className="p-3 border-t border-border flex items-center justify-between text-xs font-medium text-muted-foreground bg-surface-1 tracking-tight">
 <div className="flex items-center gap-4">
 <span>Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}</span>
   {totalCount !== undefined && <span className="text-muted-foreground">| Total: {totalCount} Records</span>}
 </div>
 <div className="flex gap-1">
  <button
  type="button"
  aria-label="Previous page"
  onClick={() => handlePageChange(table.getState().pagination.pageIndex - 1)}
 disabled={!table.getCanPreviousPage()}
 className="h-8 px-3 bg-surface-1 border border-border text-muted-foreground hover:text-primary disabled:opacity-30 transition-colors flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
 >
 <ChevronLeft className="w-4 h-4" />
 </button>
  <button
  type="button"
  aria-label="Next page"
  onClick={() => handlePageChange(table.getState().pagination.pageIndex + 1)}
 disabled={!table.getCanNextPage()}
 className="h-8 px-3 bg-surface-1 border border-border text-muted-foreground hover:text-primary disabled:opacity-30 transition-colors flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
 >
 <ChevronRight className="w-4 h-4" />
 </button>
 </div>
 </div>
 )}
 </div>
 </div>
 );
}
