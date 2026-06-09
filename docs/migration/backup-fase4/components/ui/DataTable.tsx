// [2026-05-17] engineer@sistem.id
// CHANGE  : Re-routed empty state illustration to render inline within a high-density 10-row grid layout.
// REASON  : Satisfy user request ("kalau emang gak ada data jadi berasa harus ngisi gitu dan zebra strip hanya untuk data terisi") to maintain constant NOC structural density.
// IMPACT  : DataTable rendering lifecycle when empty.
// REF     : NOC-EMPTY-GRID-PROMPT

// [2026-05-04] Antigravity
// CHANGE  : Added optional 'id' property to Column interface and ensured structural grid integrity
// REASON  : Supporting explicit column identification and resolving 'div-heavy' visual inconsistency
// IMPACT  : All DataTables across the system; improves architectural clarity and alignment
// REF     : NOC-UI-TABLE-STRUCT

import React, { useState, useEffect } from 'react';
import {
    flexRender,
    getCoreRowModel,
    getSortedRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    useReactTable,
    type SortingState,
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
} from '@tabler/icons-react';
import { Input } from './Input';
import { Checkbox } from './Checkbox';
import { cn } from '@/lib/utils';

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

interface DataTableProps<T> {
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
    onSelectionChange?: (selectedItems: T[]) => void;
    _selectedRows?: T[];
    density?: 'compact' | 'normal' | 'relaxed';
    actions?: (item: T) => React.ReactNode;
    hidePagination?: boolean;
    borderless?: boolean;
    rowClassName?: string | ((item: T) => string);
    footer?: React.ReactNode | ((table: Table<T>) => React.ReactNode);
    minRows?: number;
    zebra?: boolean;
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
    onSelectionChange,
    _selectedRows = [],
    density = 'compact',
    actions,
    hidePagination = false,
    borderless = false,
    rowClassName,
    footer,
    minRows = 10,
    zebra = true,
}: DataTableProps<T>) {
    const [sorting, setSorting] = useState<SortingState>([]);
    const [globalFilter, setGlobalFilter] = useState('');
    const [rowSelection, setRowSelection] = React.useState({});
    const isClientSide = clientSidePagination || (!onPageChange && !totalCount);
    const [pagination, setPagination] = React.useState({
        pageIndex: isClientSide ? 0 : page - 1,
        pageSize: pageSize,
    });

    const tableColumns = React.useMemo<ColumnDef<T>[]>(() => {
        const mapColumn = (col: Column<T>): ColumnDef<T> => {
            const columnDef: ColumnDef<T> = {
                id: col.id || (col.accessorKey as string) || col.header,
                ...(col.accessorKey ? { accessorKey: col.accessorKey as string } : {}),
                ...(col.size ? { size: col.size } : {}),
                header: ({ column }: HeaderContext<T, unknown>) => {
                    const isSorted = column.getIsSorted?.() || false;
                    return (
                        <div
                            className={cn(
                                "flex items-center gap-2 transition-all group py-1",
                                col.align === 'right' ? "justify-end" : col.align === 'center' ? "justify-center" : "justify-start",
                                col.sortable ? "cursor-pointer select-none" : ""
                            )}
                            onClick={() => {
                                if (!col.sortable) return;
                                const current = column.getIsSorted();
                                if (!current) column.toggleSorting(false);
                                else if (current === 'asc') column.toggleSorting(true);
                                else column.clearSorting();
                            }}
                        >
                            <span className={cn(
                                "text-[11.5px] font-bold tracking-normal transition-colors",
                                isSorted ? "text-primary" : "text-zinc-400 group-hover:text-zinc-200"
                            )}>
                                {col.header}
                            </span>
                            {col.sortable && (
                                <div className={cn(
                                    "transition-all duration-300",
                                    isSorted ? "opacity-100 scale-110" : "opacity-0 group-hover:opacity-40 scale-90"
                                )}>
                                    {isSorted === 'asc' && <ArrowUp className="w-3 h-3 text-primary" />}
                                    {isSorted === 'desc' && <ArrowDown className="w-3 h-3 text-primary" />}
                                    {!isSorted && <ArrowsSort className="w-3 h-3 text-zinc-500" />}
                                </div>
                            )}
                        </div>
                    );
                },
                cell: ({ row }: CellContext<T, unknown>) => {
                    const cellContent = col.cell ? col.cell(row.original) : (col.accessorKey ? ((row.original as Record<string, unknown>)[col.accessorKey as string] ?? '-') : '-');
                    
                    if (col.cell) {
                        return cellContent as React.ReactElement;
                    }
                    
                    return (
                        <div className={cn(
                            "transition-all duration-200 text-[11.5px] font-medium text-zinc-300",
                            isClientSide && "text-[11.5px]"
                        )}>
                            {typeof cellContent === 'number' ? cellContent.toFixed(2) : String(cellContent)}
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
                    <div className="px-1">
                        <Checkbox
                            checked={table.getIsAllPageRowsSelected()}
                            onCheckedChange={(val) => table.toggleAllPageRowsSelected(val)}
                            className="scale-75"
                            boxClassName="border-zinc-500/70 bg-zinc-950/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] peer-checked:border-primary peer-checked:bg-primary"
                        />
                    </div>
                ),
                cell: ({ row }) => (
                    <div className="flex items-center justify-center">
                        <Checkbox
                            checked={row.getIsSelected()}
                            disabled={!row.getCanSelect()}
                            onCheckedChange={(val) => row.toggleSelected(val)}
                            className="scale-75"
                            boxClassName="border-zinc-500/70 bg-zinc-950/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] peer-checked:border-primary peer-checked:bg-primary"
                        />
                    </div>
                ),
                enableSorting: false,
                size: 32,
            });
        }

        baseCols.push(...columns.map(mapColumn));

        // [2026-05-17] engineer@sistem.id
        // CHANGE  : Standardized Actions column width (110) and added explicit right alignment metadata.
        // REASON  : Resolves layout misalignment where action icons were squeezed and the cell alignment fell back to left-aligned.
        // IMPACT  : All DataTables rendering action buttons; ensures pixel-perfect column sizing.
        // REF     : CNIAP-UI-TABLE-ALIGN
        if (actions || onEdit || onDelete) {
            baseCols.push({
                id: 'actions',
                // [2026-05-17] engineer@sistem.id
                // CHANGE  : Standardized Action column header to match exactly the style of all other headers.
                // REASON  : User requested the Action text to match the other table headers exactly, removing visual padding offsets and aligning structure.
                // IMPACT  : Action column header styling and layout.
                // REF     : CNIAP-UI-TABLE-ALIGN-POLISH
                header: () => (
                    <div className="flex items-center justify-center gap-2 transition-all group py-1">
                        <span className="text-[11.5px] font-bold tracking-normal text-zinc-400 group-hover:text-zinc-100 transition-colors">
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
                                        onClick={() => onEdit(row.original)}
                                        className="h-7 w-7 flex items-center justify-center text-zinc-600 hover:text-primary hover:bg-primary/5 transition-all"
                                    >
                                        <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                )}
                                {onDelete && (
                                    <button
                                        onClick={() => onDelete(row.original)}
                                        className="h-7 w-7 flex items-center justify-center text-zinc-600 hover:text-destructive hover:bg-destructive/5 transition-all"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                ),
                size: 110,
                meta: {
                    align: 'center'
                }
            });
        }

        return baseCols;
    }, [columns, onEdit, onDelete, enableRowSelection, actions, isClientSide]);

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
        // [2026-05-19] engineer@sistem.id
        // CHANGE  : Changed pageCount default override fallback from -1 to undefined for client-side mode.
        // REASON  : Passing -1 explicitly overrides TanStack's internally calculated pageCount, causing table.getPageCount() to return -1 and hiding all page navigation controls that rely on pageCount > 1.
        // IMPACT  : All DataTables utilizing client-side pagination (like RADIUS User/NAS tables).
        // REF     : none
        pageCount: !isClientSide && totalCount ? Math.ceil(totalCount / pageSize) : undefined,
        enableRowSelection: enableRowSelection,
    });

    // [2026-05-10] engineer@sistem.id
    // CHANGE  : Hardened selection change effect with deep comparison and stable ref.
    // REASON  : Prevents "Maximum update depth exceeded" when onSelectionChange triggers parent re-renders.
    // IMPACT  : Selection performance and stability.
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

    return (
        <div className="flex flex-col gap-3">
            {(title || onRefresh || onCreate) && (
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 px-1">
                    <div className="flex flex-col gap-1">
                        {title && <div className="text-[13px] font-semibold text-foreground-secondary">{title}</div>}
                    </div>

                    <div className="flex items-center gap-1.5">
                        {onRefresh && (
                            <button
                                onClick={onRefresh}
                                className="h-8 px-3 bg-surface-1 border border-border/40 text-muted-foreground hover:text-primary hover:border-primary/40 transition-all text-[10px] font-bold tracking-tight flex items-center gap-2"
                                disabled={loading}
                            >
                                <Refresh className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
                                <span>Sync</span>
                            </button>
                        )}
                        {onCreate && (
                            <button
                                onClick={onCreate}
                                className="h-8 bg-primary text-white text-[10px] font-bold px-4 tracking-tight shadow-[0_0_15px_rgba(0,111,255,0.2)] hover:shadow-[0_0_25px_rgba(0,111,255,0.4)] transition-all"
                            >
                                <Plus className="w-3.5 h-3.5 mr-2 inline" />
                                Add Node
                            </button>
                        )}
                    </div>
                </div>
            )}

            {(enableSearch || searchComponent) && (
                <div className="flex flex-col sm:flex-row gap-3 items-center">
                    {enableSearch && (
                        <div className="relative flex-1 w-full sm:max-w-md group">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-600 group-focus-within:text-primary transition-all" />
                            <Input
                                value={globalFilter ?? ''}
                                onChange={(e) => setGlobalFilter(e.target.value)}
                                placeholder={searchPlaceholder}
                                className="pl-10 bg-surface-1/50 border-border/40 focus:border-primary/40 transition-all h-9 text-[11px] font-medium tracking-tight rounded-none placeholder:text-zinc-700"
                            />
                        </div>
                    )}
                    {searchComponent && <div className="flex-1">{searchComponent}</div>}
                </div>
            )}

            <div className={cn(
                "w-full rounded-none bg-surface-0 overflow-hidden flex flex-col shadow-none border-t border-border/60",
                !borderless && "border-x border-b border-border/60"
            )}>
                <div className="w-full overflow-x-auto custom-scrollbar relative">
                    {/* [2026-05-17] engineer@sistem.id
                        CHANGE  : Upgraded table width to use both w-full and min-w-full.
                        REASON  : Solves the horizontal clipping bug where table row background colors (zebra striping) cut off at the viewport boundary when columns overflowed.
                        IMPACT  : DataTable.tsx responsive layout and background spanning
                        REF     : NOC-TABLE-CLIPPING-FIX */}
                    <table className="w-full min-w-full text-sm text-left border-collapse">
                        <thead className={cn(
                            "bg-surface-1/80 backdrop-blur-sm border-b border-border/60",
                            stickyHeader && "sticky top-0 z-10"
                        )}>
                            {/* [2026-05-17] engineer@sistem.id
                                CHANGE  : Implemented robust isPlaceholder skipping that accounts for root columns in nested headers.
                                REASON  : Root columns have their actual headers placed at the bottom row by TanStack Table, but must start rendering at the top row with rowSpan=2. Skipping them only in lower rows ensures clean spanning and resolves top-row blank box gaps.
                                IMPACT  : DataTable header row grid layout and column alignment.
                                REF     : CNIAP-UI-TABLE-ROWSPAN-FIX */}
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
                                        // CHANGE  : Restricted explicit style width on headers to leaf columns only and added explicit width: 100% for w-full columns.
                                        // REASON  : Prevented grouped headers in multi-header tables from rendering with fixed pixel widths in Row 0, and guarantees that w-full columns (e.g. Identity) are assigned style width: 100% in the DOM, forcing layout engine horizontal stretching.
                                        // IMPACT  : DataTable header sizing and stretching.
                                        // REF     : CNIAP-UI-TABLE-STYLE-STRETCH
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
                                                    // CHANGE  : Standardized vertical alignment for multi-row spanning headers.
                                                    // REASON  : Aligns spanning leaf headers (like select checkbox and Action text) to the bottom row, matching all other leaf headers perfectly.
                                                    // IMPACT  : DataTable column alignment.
                                                    rowSpan > 1 ? (density === 'compact' ? 'pb-2.5 pt-4' : density === 'relaxed' ? 'pb-6 pt-8' : 'pb-4 pt-6') : (density === 'compact' ? 'py-2.5' : density === 'relaxed' ? 'py-6' : 'py-4'),
                                                    'whitespace-nowrap border-r border-border/20 last:border-r-0 bg-[#161619]',
                                                    rowSpan > 1 ? 'align-bottom' : 'align-middle',
                                                    meta?.align === 'right' ? 'text-right' : meta?.align === 'center' ? 'text-center' : 'text-left',
                                                    meta?.className
                                                )}
                                                style={{ width: widthStyle }}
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
                                Array.from({ length: 10 }).map((_, i) => (
                                    <tr key={i} className="border-b border-border/10">
                                        {table.getVisibleFlatColumns().map((_, j) => (
                                            <td key={j} className={cn(
                                                "px-4",
                                                density === 'compact' ? 'py-2' : density === 'relaxed' ? 'py-6' : 'py-4'
                                            )}>
                                                <div className="h-3 bg-surface-1/40 animate-pulse w-full rounded-none" />
                                            </td>
                                        ))}
                                    </tr>
                                ))
                            ) : table.getRowModel().rows.length === 0 && minRows === 0 ? (
                                <tr>
                                    <td colSpan={table.getVisibleFlatColumns().length} className="bg-surface-0/20">
                                        <div className="flex flex-col items-center justify-center py-24 gap-4 opacity-100 animate-in fade-in zoom-in-95 duration-500">
                                            <div className="w-12 h-12 bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-600 shadow-[inset_0_0_20px_rgba(0,0,0,0.5)]">
                                                {emptyIcon || <FileX2 size={24} strokeWidth={1.5} />}
                                            </div>
                                            <div className="flex flex-col items-center gap-1 text-center">
                                                <div className="text-[11px] font-bold text-zinc-300 tracking-tight">{emptyTitle}</div>
                                                <div className="text-[10px] font-medium text-zinc-500 max-w-[200px]">{emptyDescription}</div>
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
                                            "group transition-all duration-150 border-b border-zinc-800/10 last:border-0",
                                            // [2026-05-17] engineer@sistem.id
                                            // CHANGE  : Standardized alternating zebra striping colors to solid, non-transparent premium deep grays (#121214 and #19191d).
                                            // REASON  : Transparent opacities (/65 and /45) caused color bleeding, visual splitting across columns, and disjointed gaps between real data and empty filler rows.
                                            // IMPACT  : DataTable.tsx row rendering and zebra consistency
                                            // REF     : NOC-ZEBRA-UNIFICATION
                                            zebra && idx % 2 === 0 ? "bg-[#121214]" : "bg-[#19191d]",
                                            row.getIsSelected() ? "bg-blue-600/5" : "hover:bg-[#202025]",
                                            typeof rowClassName === 'function' ? rowClassName(row.original) : rowClassName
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
                                                        // CHANGE  : Replaced last:border-0 with last:border-r-0 to guarantee clean edge removal.
                                                        // REASON  : Ensures that the right border of the final column (actions) is fully neutralized in all layout engines.
                                                        // IMPACT  : DataTable rightmost column rendering.
                                                        'align-middle relative transition-colors border-r border-border/10 last:border-r-0',
                                                        meta?.align === 'right' ? 'text-right' : meta?.align === 'center' ? 'text-center' : 'text-left',
                                                        meta?.className
                                                    )}
                                                    style={{ width: shouldStretch ? '100%' : (cell.column.getSize() !== 150 ? cell.column.getSize() : undefined) }}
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
                            {!loading && table.getRowModel().rows.length < minRows && (
                                Array.from({ length: minRows - table.getRowModel().rows.length }).map((_, i) => {
                                    const isFirstEmpty = i === 0 && table.getRowModel().rows.length === 0;

                                    if (isFirstEmpty) {
                                        return (
                                            <tr key="empty-prompt" className="border-b border-zinc-800/10 bg-[#0c0c0e] transition-colors group/prompt">
                                                <td colSpan={table.getVisibleFlatColumns().length} className="px-4 py-5 align-middle">
                                                    {/* [2026-05-18] engineer@sistem.id
                                                        CHANGE  : Changed empty state from left-right split to full-center layout.
                                                        REASON  : justify-between caused icon+text to stick left and action button to float right — looked misaligned.
                                                        IMPACT  : DataTable empty state row visual alignment.
                                                        REF     : NAS-EMPTY-STATE-CENTER */}
                                                    <div className="flex flex-col items-center justify-center gap-3 py-6">
                                                        <div className="w-8 h-8 rounded bg-zinc-900 border border-zinc-800/80 flex items-center justify-center text-zinc-500 shadow-[inset_0_0_8px_rgba(0,0,0,0.6)]">
                                                            {emptyIcon || <FileX2 size={16} />}
                                                        </div>
                                                        <div className="flex flex-col items-center gap-1 text-center">
                                                            <span className="text-[11px] font-bold text-zinc-300 tracking-tight leading-none">{emptyTitle}</span>
                                                            <span className="text-[10px] text-zinc-500 font-medium leading-none mt-0.5">{emptyDescription}</span>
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
                                        <tr key={`empty-${i}`} className={cn(
                                            "border-b border-zinc-800/20 last:border-0",
                                            // [2026-05-17] engineer@sistem.id
                                            // CHANGE  : Configured solid dark background (#0c0c0e) for empty filler rows.
                                            // REASON  : Ensures zebra striping is only active on actual rows that contain data, avoiding visual clutter on empty space.
                                            // IMPACT  : DataTable.tsx empty row styling
                                            // REF     : none
                                            "bg-[#0c0c0e]"
                                        )}>
                                            {/* [2026-05-17] engineer@sistem.id
                                                CHANGE  : Aligned empty filler cells with the exact same width styles, borders, and column-specific padding as real cells.
                                                REASON  : Prevented empty cells with no content from collapsing to minimum padding width (32px), which caused empty rows to misalign under wide header columns and spawned the blank black gap strip on the right side of empty spaces.
                                                IMPACT  : DataTable.tsx empty filler rows pixel-perfect layout and horizontal alignment.
                                                REF     : CNIAP-UI-TABLE-EMPTY-ALIGN-STRETCH */}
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
                                                            'align-middle relative border-r border-border/10 last:border-r-0'
                                                        )}
                                                        style={{ width: widthStyle }}
                                                    >
                                                        <div className="h-4" />
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    );
                                })
                            )}

                            {footer && (
                                <tr className="bg-zinc-900 border-t border-zinc-800 sticky bottom-0 z-10 backdrop-blur-md">
                                    {typeof footer === 'function' ? footer(table) : footer}
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {!hidePagination && !footer && (
                    <div className="p-3 border-t border-border/60 flex items-center justify-between text-[10px] font-bold text-muted-foreground bg-surface-1/40 tracking-tight">
                        <div className="flex items-center gap-4">
                            <span>Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}</span>
                            {totalCount && <span className="text-zinc-700">| Total: {totalCount} Records</span>}
                        </div>
                        <div className="flex gap-1">
                            <button
                                onClick={() => handlePageChange(table.getState().pagination.pageIndex - 1)}
                                disabled={!table.getCanPreviousPage()}
                                className="h-7 px-3 bg-surface-1 border border-border/40 text-muted-foreground hover:text-primary disabled:opacity-30 transition-all flex items-center"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>
                            <button
                                onClick={() => handlePageChange(table.getState().pagination.pageIndex + 1)}
                                disabled={!table.getCanNextPage()}
                                className="h-7 px-3 bg-surface-1 border border-border/40 text-muted-foreground hover:text-primary disabled:opacity-30 transition-all flex items-center"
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


