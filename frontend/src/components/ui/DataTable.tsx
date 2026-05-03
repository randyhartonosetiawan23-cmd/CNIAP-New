"use client";

/**
 * High-level data grid: TanStack Table + search, pagination, row selection.
 * Low-level markup lives in `Table.tsx` primitives.
 */
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Checkbox } from '@/components/ui/Checkbox';
import {
    flexRender,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
    type ColumnDef,
    type SortingState
} from '@tanstack/react-table';
import {
    IconArrowsSort as ArrowsSort,
    IconArrowNarrowUp as ArrowUp,
    IconArrowNarrowDown as ArrowDown,
    IconChevronLeft as ChevronLeft,
    IconChevronRight as ChevronRight,
    IconFileX as FileX2,
    IconDotsVertical as MoreVertical,
    IconPencil as Pencil,
    IconPlus as Plus,
    IconRefresh as RefreshCw,
    IconSearch as Search,
    IconTrash as Trash2
} from '@tabler/icons-react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuDestructiveItem,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { cn } from '@/lib/utils';
import React, { useEffect, useState } from 'react';

// ==============================================================================
// TYPES
// ==============================================================================

export interface Column<T> {
    header: string;
    accessorKey?: keyof T;
    cell?: (item: T) => React.ReactNode;
    sortable?: boolean;
    width?: string; // Optional width hint
}

interface DataTableProps<T> {
    data: T[];
    columns: Column<T>[];
    onEdit?: (item: T) => void;
    onDelete?: (item: T) => void;
    onCreate?: () => void;
    onRefresh?: () => void;
    title: React.ReactNode;
    loading?: boolean;
    // Search and Filter props
    enableSearch?: boolean;
    searchPlaceholder?: string;
    searchComponent?: React.ReactNode;
    emptyIcon?: React.ReactNode;
    emptyTitle?: string;
    emptyDescription?: string;
    // Pagination
    totalCount?: number;
    page?: number;
    pageSize?: number;
    onPageChange?: (page: number) => void;
    clientSidePagination?: boolean;
    // Display options
    stickyHeader?: boolean;
    // Selection props
    enableRowSelection?: boolean;
    onSelectionChange?: (selectedItems: T[]) => void;
    // Density
    density?: 'compact' | 'normal' | 'relaxed';
    // Custom row actions
    actions?: (item: T) => React.ReactNode;
}

// ==============================================================================
// COMPONENT
// ==============================================================================

/**
 * Data Table Component.
 *
 * Features:
 * - Pagination (Client/Server)
 * - Sorting
 * - Filtering
 * - Selection
 *
 * @param data - Array of data objects
 * @param columns - Column definitions
 */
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
    searchPlaceholder = "Search...",
    searchComponent,
    emptyIcon,
    emptyTitle = "No data found",
    emptyDescription = "No results match your criteria",
    totalCount,
    page = 1,
    pageSize = 20,
    onPageChange,
    clientSidePagination = false,
    stickyHeader = true,
    enableRowSelection = false,
    onSelectionChange,
    density = 'normal',
    actions,
}: DataTableProps<T>) {
    // State
    const [sorting, setSorting] = useState<SortingState>([]);
    const [globalFilter, setGlobalFilter] = useState('');
    const [rowSelection, setRowSelection] = useState({});

    // Map legacy Column props to TanStack ColumnDef
    const tableColumns = React.useMemo<ColumnDef<T>[]>(() => {
        const baseCols: ColumnDef<T>[] = [];

        // Checkbox Column
        if (enableRowSelection) {
            baseCols.push({
                id: 'select',
                header: ({ table }) => (
                    <div className="px-1">
                        <Checkbox
                            checked={table.getIsAllPageRowsSelected()}
                            onCheckedChange={(val) => table.toggleAllPageRowsSelected(val)}
                            className="scale-90"
                        />
                    </div>
                ),
                cell: ({ row }) => (
                    <div className="flex items-center justify-center">
                        <Checkbox
                            checked={row.getIsSelected()}
                            disabled={!row.getCanSelect()}
                            onCheckedChange={(val) => row.toggleSelected(val)}
                            className="scale-90"
                        />
                    </div>
                ),
                enableSorting: false,
                size: 40,
            });
        }

        // Data Columns
        baseCols.push(...columns.map((col): ColumnDef<T> => ({
            id: col.accessorKey as string || col.header,
            accessorKey: col.accessorKey as string,
            header: ({ column }) => {
                const isSorted = column.getIsSorted();
                return (
                    <div
                        className={cn(
                            "flex items-center gap-2 transition-colors",
                            col.sortable ? "cursor-pointer select-none group" : ""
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
                            "transition-colors",
                            isSorted ? "text-foreground" : "text-foreground-secondary group-hover:text-foreground"
                        )}>
                            {col.header}
                        </span>
                        {col.sortable && (
                            <div className={cn(
                                "transition-all duration-200",
                                isSorted ? "opacity-100 scale-110" : "opacity-20 group-hover:opacity-50 scale-100"
                            )}>
                                {isSorted === 'asc' && <ArrowUp className="w-3.5 h-3.5 text-primary brightness-125" />}
                                {isSorted === 'desc' && <ArrowDown className="w-3.5 h-3.5 text-primary brightness-125" />}
                                {!isSorted && <ArrowsSort className="w-3.5 h-3.5 text-foreground-muted" />}
                            </div>
                        )}
                    </div>
                );
            },
            cell: ({ row }) => {
                if (col.cell) return col.cell(row.original);
                return (row.original as Record<string, unknown>)[col.accessorKey as string] ?? '-';
            },
            enableSorting: col.sortable,
        })));

        // Actions Column
        if (onEdit || onDelete || actions) {
            baseCols.push({
                id: 'actions',
                header: '',
                enableSorting: false,
                size: actions ? 140 : 48,
                cell: ({ row }) => (
                    <div className="flex justify-end items-center gap-2">
                        {actions && actions(row.original)}
                        {(onEdit || onDelete) && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button
                                        onClick={(e) => e.stopPropagation()}
                                        className="p-1.5 rounded-none text-foreground-muted hover:text-foreground hover:bg-surface-highlight opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all focus:outline-none focus-visible:ring-1 focus-visible:ring-primary/50"
                                        aria-label="Row actions"
                                    >
                                        <MoreVertical className="w-4 h-4" />
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    {onEdit && (
                                        <DropdownMenuItem
                                            onClick={(e) => { e.stopPropagation(); onEdit(row.original); }}
                                        >
                                            <Pencil className="w-3.5 h-3.5" />
                                            Edit
                                        </DropdownMenuItem>
                                    )}
                                    {onEdit && onDelete && <DropdownMenuSeparator />}
                                    {onDelete && (
                                        <DropdownMenuDestructiveItem
                                            onClick={(e) => { e.stopPropagation(); onDelete(row.original); }}
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                            Delete
                                        </DropdownMenuDestructiveItem>
                                    )}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </div>
                ),
            });
        }

        return baseCols;
    }, [columns, onEdit, onDelete, enableRowSelection, actions]);

    // Deduce pagination mode for backward compatibility
    const isClientSide = clientSidePagination || (!onPageChange && !totalCount);

    // Initialize Table
    const table = useReactTable({
        data,
        columns: tableColumns,
        state: {
            sorting,
            globalFilter,
            rowSelection,
            pagination: {
                pageIndex: isClientSide ? 0 : page - 1,
                pageSize: pageSize,
            },
        },
        getRowId: (row) => String(row.id), // Use ID for selection stability
        onSortingChange: setSorting,
        onGlobalFilterChange: setGlobalFilter,
        onRowSelectionChange: setRowSelection,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getPaginationRowModel: isClientSide ? getPaginationRowModel() : undefined,
        manualPagination: !isClientSide,
        pageCount: !isClientSide && totalCount ? Math.ceil(totalCount / pageSize) : -1,
        enableRowSelection: enableRowSelection,
    });

    // Notify parent of selection changes (Effect)
    useEffect(() => {
        if (!onSelectionChange) return;
        const selectedItems = table.getSelectedRowModel().rows.map(row => row.original);
        onSelectionChange(selectedItems);
    }, [rowSelection, table, onSelectionChange]);


    // Handle Pagination
    const handlePageChange = (newPageIdx: number) => {
        if (onPageChange) {
            onPageChange(newPageIdx + 1);
        } else if (isClientSide) {
            table.setPageIndex(newPageIdx);
        }
    };

    return (
        <div className="space-y-4">
            {/* Header Area */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 px-1">
                <div className="flex flex-col gap-1.5">
                    <div className="text-xl font-black tracking-tight text-foreground">{title}</div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                    {Object.keys(rowSelection).length > 0 && (
                        <div className="mr-2 px-3 py-1.5 rounded-none bg-primary/5 text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-2">
                            <div className="w-1 h-1 rounded-none bg-primary" />
                            <span>{Object.keys(rowSelection).length} Selected</span>
                        </div>
                    )}

                    {onRefresh && (
                        <Button
                            variant="outline"
                            size="icon"
                            onClick={onRefresh}
                            className="h-9 w-9"
                            title="Refresh"
                            disabled={loading}
                        >
                            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                        </Button>
                    )}
                    {onCreate && (
                        <Button
                            onClick={onCreate}
                            className="h-9"
                        >
                            <Plus className="w-4 h-4" />
                            <span>Add New</span>
                        </Button>
                    )}
                </div>
            </div>

            {/* Search & Filters */}
            {(enableSearch || searchComponent) && (
                <div className="flex flex-col sm:flex-row gap-4 items-center">
                    {enableSearch && (
                        <div className="relative flex-1 w-full sm:max-w-md group">
                            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/50 group-focus-within:text-primary transition-colors" />
                            <Input
                                value={globalFilter ?? ''}
                                onChange={(e) => setGlobalFilter(e.target.value)}
                                placeholder={searchPlaceholder}
                                className="pl-11 bg-surface-2 focus:bg-surface-highlight transition-all h-10 text-sm font-medium rounded-none border-none"
                            />
                        </div>
                    )}
                    {searchComponent && <div className="flex-1 w-full">{searchComponent}</div>}
                </div>
            )}

            {/* Table Container */}
            <div className="rounded-none bg-surface-1 overflow-hidden flex flex-col min-h-100 shadow-none">
                <div className="overflow-x-auto custom-scrollbar flex-1 relative bg-surface-1">
                    <table className="w-full text-sm text-left border-collapse bg-surface-1">
                        <thead className={`text-[10px] uppercase font-bold tracking-[0.25em] text-foreground-secondary bg-surface-highlight border-b border-border-strong ${stickyHeader ? 'sticky top-0 z-10' : ''}`}>
                            {table.getHeaderGroups().map(headerGroup => (
                                <tr key={headerGroup.id}>
                                    {headerGroup.headers.map(header => (
                                        <th
                                            key={header.id}
                                            className={`${header.id === 'select' ? 'px-4' : 'px-6'} py-4 whitespace-nowrap text-left align-middle`}
                                            style={{ width: header.getSize() !== 150 ? header.getSize() : undefined }}
                                        >
                                            {header.isPlaceholder
                                                ? null
                                                : flexRender(
                                                    header.column.columnDef.header,
                                                    header.getContext()
                                                )}
                                        </th>
                                    ))}
                                </tr>
                            ))}
                        </thead>
                        <tbody className="divide-y divide-border/30">
                            {loading ? (
                                // Premium Skeleton Loading Rows
                                Array.from({ length: 5 }).map((_, rowIdx) => (
                                    <tr key={`skeleton-${rowIdx}`} className="border-b border-border/60">
                                        {tableColumns.map((_, colIdx) => (
                                            <td key={`skeleton-${rowIdx}-${colIdx}`} className="px-4 py-3">
                                                <div
                                                    className="h-4 rounded-none bg-linear-to-r from-white/5 via-white/10 to-white/5 animate-shimmer"
                                                    style={{
                                                        width: colIdx === 0 ? '70%' : colIdx === tableColumns.length - 1 ? '50%' : '85%',
                                                        animationDelay: `${rowIdx * 100}ms`
                                                    }}
                                                />
                                            </td>
                                        ))}
                                    </tr>
                                ))
                            ) : table.getRowModel().rows.length === 0 ? (
                                <tr>
                                    <td colSpan={tableColumns.length} className="px-6 py-24 text-center">
                                        <div className="flex flex-col items-center gap-3 opacity-70">
                                            <div className="p-4 rounded-none bg-surface-2/80 text-muted-foreground">
                                                {emptyIcon || <FileX2 className="w-8 h-8" />}
                                            </div>
                                            <div>
                                                <p className="font-medium text-foreground">{emptyTitle}</p>
                                                <p className="text-sm text-muted-foreground">{emptyDescription}</p>
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                table.getRowModel().rows.map(row => (
                                    <tr
                                        key={row.id}
                                        className={cn(
                                            "group transition-colors border-b border-border last:border-0",
                                            row.getIsSelected() 
                                                ? "bg-surface-highlight/30" 
                                                : "hover:bg-surface-highlight/10"
                                        )}
                                    >
                                        {row.getVisibleCells().map((cell, cellIdx) => (
                                            <td key={cell.id} className={cn(
                                                density === 'compact' && 'px-4 py-3 text-xs',
                                                density === 'normal' && `${cell.column.id === 'select' ? 'px-4' : 'px-6'} py-4 text-sm`,
                                                density === 'relaxed' && 'px-6 py-4 text-base',
                                                "text-foreground/80 group-hover:text-foreground transition-colors overflow-hidden text-ellipsis relative"
                                            )}>
                                                {/* Selection Indicator Accent - Placed in the first cell */}
                                                {cellIdx === 0 && row.getIsSelected() && (
                                                    <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary z-10" />
                                                )}
                                                {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                            </td>
                                        ))}
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination Footer */}
                <div className="p-4 border-t border-border flex items-center justify-between text-xs text-foreground-muted bg-surface-1">
                    <div className="flex items-center gap-4">
                        <span>
                            Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount() === -1 ? 1 : table.getPageCount()}
                        </span>
                        {Object.keys(rowSelection).length > 0 && (
                            <span className="text-primary/90 font-bold tracking-tight">{Object.keys(rowSelection).length} SELECTED</span>
                        )}
                    </div>

                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            size="icon"
                            onClick={() => handlePageChange(table.getState().pagination.pageIndex - 1)}
                            disabled={!table.getCanPreviousPage()}
                            className="h-8 w-8"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </Button>
                        <Button
                            variant="outline"
                            size="icon"
                            onClick={() => handlePageChange(table.getState().pagination.pageIndex + 1)}
                            disabled={!table.getCanNextPage()}
                            className="h-8 w-8"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
