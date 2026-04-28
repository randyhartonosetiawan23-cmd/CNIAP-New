"use client";

/**
 * High-level data grid: TanStack Table + search, pagination, row selection.
 * Low-level markup lives in `Table.tsx` primitives.
 */
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import type {
    ColumnDef,
    SortingState
} from '@tanstack/react-table';
import {
    flexRender,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
} from '@tanstack/react-table';
import {
    IconSelector as ArrowUpDown,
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
import { IconCheck as Check, IconCircle as Circle } from "@tabler/icons-react";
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

    // Notify parent on selection change
    useEffect(() => {
        if (!onSelectionChange) return;
        // const selectedIds = Object.keys(rowSelection);
        // const selectedItems = data.filter((item, index) => rowSelection[index] || rowSelection[item.id]);
        // Note: TanStack uses row index or ID depending on config.
        // We need to be careful. Let's configure getRowId.
    }, [rowSelection, data, onSelectionChange]);

    // Map legacy Column props to TanStack ColumnDef
    const tableColumns = React.useMemo<ColumnDef<T>[]>(() => {
        const baseCols: ColumnDef<T>[] = [];

        // Checkbox Column
        if (enableRowSelection) {
            baseCols.push({
                id: 'select',
                header: ({ table }) => (
                    <div className="px-1">
                        <input
                            type="checkbox"
                            checked={table.getIsAllPageRowsSelected()}
                            onChange={table.getToggleAllPageRowsSelectedHandler()}
                            className="appearance-none w-4 h-4 rounded border border-(--color-border) bg-(--color-input) checked:bg-(--color-primary) checked:border-(--color-primary) focus:ring-1 focus:ring-(--color-primary)/50 transition-all cursor-pointer relative"
                        />
                    </div>
                ),
                cell: ({ row }) => (
                    <div className="px-1">
                        <input
                            type="checkbox"
                            checked={row.getIsSelected()}
                            disabled={!row.getCanSelect()}
                            onChange={row.getToggleSelectedHandler()}
                            className="appearance-none w-4 h-4 rounded border border-(--color-border) bg-(--color-input) checked:bg-(--color-primary) checked:border-(--color-primary) focus:ring-1 focus:ring-(--color-primary)/50 transition-all cursor-pointer disabled:opacity-50"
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
            header: ({ column }: { column: { getIsSorted: () => boolean | 'asc' | 'desc'; toggleSorting: (asc: boolean) => void } }) => {
                return (
                    <div
                        className={`flex items-center gap-2 ${col.sortable ? 'cursor-pointer select-none group' : ''}`}
                        onClick={() => col.sortable && column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        {col.header}
                        {col.sortable && (
                            <ArrowUpDown className={`w-3 h-3 transition-opacity ${column.getIsSorted() ? 'opacity-100 text-primary' : 'opacity-20 group-hover:opacity-50'}`} />
                        )}
                    </div>
                );
            },
            cell: ({ row }: { row: { original: T } }) => {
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
                                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-[rgba(255,255,255,0.08)] opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all focus:outline-none focus-visible:ring-1 focus-visible:ring-[rgba(6,182,212,0.5)]"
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
    // eslint-disable-next-line react-hooks/incompatible-library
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
        // const selectedRowModel = table.getSelectedRowModel();
        // Since we enabled getCoreRowModel we can get selected rows directly if we use getSelectedRowModel,
        // but typically with server-side pagination we might only have IDs. 
        // However, TanStack's getSelectedRowModel() usually works for client-side data available.
        // For simpler use case with current page data:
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
                    <div className="text-xl font-black tracking-tight text-foreground drop-shadow-sm">{title}</div>
                    {(totalCount !== undefined || data.length > 0) && (
                        <div className="flex items-center gap-1.5 opacity-40">
                            <div className="w-1 h-1 rounded-full bg-primary" />
                            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">
                                {totalCount ?? data.length} Network Nodes Detected
                            </span>
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                    {Object.keys(rowSelection).length > 0 && (
                        <div className="mr-2 px-3 py-1.5 rounded-xl bg-primary/5 text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-2 animate-pulse">
                            <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                            <span>{Object.keys(rowSelection).length} Orchestration Targets</span>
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
                                className="pl-11 bg-surface-subtle/30 border-white/5 focus:bg-surface-subtle/50 transition-all h-10 text-sm font-medium"
                            />
                        </div>
                    )}
                    {searchComponent && <div className="flex-1 w-full">{searchComponent}</div>}
                </div>
            )}

            {/* Table Container */}
            <div className="rounded-2xl border border-white/[0.04] bg-white/[0.02] overflow-hidden flex flex-col min-h-100 shadow-2xl shadow-black/20">
                <div className="overflow-x-auto custom-scrollbar flex-1 relative">
                    <table className="w-full text-sm text-left border-collapse">
                        <thead className={`text-[10px] uppercase font-black tracking-widest text-muted-foreground/50 bg-white/[0.01] border-b border-white/[0.04] ${stickyHeader ? 'sticky top-0 z-10 backdrop-blur-xl' : ''}`}>
                            {table.getHeaderGroups().map(headerGroup => (
                                <tr key={headerGroup.id}>
                                    {headerGroup.headers.map(header => (
                                        <th
                                            key={header.id}
                                            className="px-6 py-3 whitespace-nowrap"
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
                        <tbody className="divide-y divide-border/60">
                            {loading ? (
                                // Premium Skeleton Loading Rows
                                Array.from({ length: 5 }).map((_, rowIdx) => (
                                    <tr key={`skeleton-${rowIdx}`} className="border-b border-border/60">
                                        {tableColumns.map((_, colIdx) => (
                                            <td key={`skeleton-${rowIdx}-${colIdx}`} className="px-4 py-3">
                                                <div
                                                    className="h-4 rounded-md bg-linear-to-r from-white/5 via-white/10 to-white/5 animate-shimmer"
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
                                            <div className="p-4 rounded-full bg-surface-2/80 text-muted-foreground">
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
                                        className={`group hover:bg-surface-highlight/50 transition-colors border-b border-border/60 last:border-0 ${row.getIsSelected() ? 'bg-[rgba(6,182,212,0.1)]' : ''}`}
                                    >
                                        {row.getVisibleCells().map(cell => (
                                            <td key={cell.id} className={`
                                                ${density === 'compact' ? 'px-2 py-1.5 text-xs' : ''}
                                                ${density === 'normal' ? 'px-4 py-3 text-sm' : ''}
                                                ${density === 'relaxed' ? 'px-6 py-4 text-base' : ''}
                                                text-foreground/80 group-hover:text-foreground transition-colors overflow-hidden text-ellipsis
                                            `}>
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
                <div className="p-4 border-t border-border/70 flex items-center justify-between text-xs text-muted-foreground bg-surface-2/45">
                    <div className="flex items-center gap-4">
                        <span>
                            Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount() === -1 ? 1 : table.getPageCount()}
                        </span>
                        {Object.keys(rowSelection).length > 0 && (
                            <span className="text-primary">{Object.keys(rowSelection).length} selected</span>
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

