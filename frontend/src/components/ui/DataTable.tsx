"use client";

import { GlassCard } from '@/components/ui/GlassCard';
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
    ArrowUpDown,
    ChevronLeft,
    ChevronRight,
    Edit2,
    FileX2,
    Plus,
    RefreshCw,
    Search,
    Trash2
} from 'lucide-react';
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
    title: string;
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
                            className="appearance-none w-4 h-4 rounded border border-[var(--color-border)] bg-[var(--color-input)] checked:bg-[var(--color-primary)] checked:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)]/50 transition-all cursor-pointer relative"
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
                            className="appearance-none w-4 h-4 rounded border border-[var(--color-border)] bg-[var(--color-input)] checked:bg-[var(--color-primary)] checked:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)]/50 transition-all cursor-pointer disabled:opacity-50"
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
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                return (row.original as Record<string, any>)[col.accessorKey as string] ?? '-';
            },
            enableSorting: col.sortable,
        })));

        // Actions Column
        if (onEdit || onDelete) {
            baseCols.push({
                id: 'actions',
                header: 'Actions',
                enableSorting: false,
                cell: ({ row }) => (
                    <div className="flex justify-end gap-1">
                        {onEdit && (
                            <button
                                onClick={(e) => { e.stopPropagation(); onEdit(row.original); }}
                                className="p-1.5 rounded-lg hover:bg-primary/10 text-primary transition-colors"
                                title="Edit"
                            >
                                <Edit2 className="w-4 h-4" />
                            </button>
                        )}
                        {onDelete && (
                            <button
                                onClick={(e) => { e.stopPropagation(); onDelete(row.original); }}
                                className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-500 transition-colors"
                                title="Delete"
                            >
                                <Trash2 className="w-4 h-4" />
                            </button>
                        )}
                    </div>
                ),
            });
        }

        return baseCols;
    }, [columns, onEdit, onDelete, enableRowSelection]);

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
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-baseline gap-3">
                    <h2 className="text-xl font-bold tracking-tight text-foreground">{title}</h2>
                    {(totalCount !== undefined || data.length > 0) && (
                        <span className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-xs font-medium text-muted-foreground">
                            {totalCount ?? data.length} Records
                        </span>
                    )}
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                    {/* Bulk Actions Placeholder if selected */}
                    {Object.keys(rowSelection).length > 0 && (
                        <div className="mr-2 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20 text-xs font-medium text-primary flex items-center gap-2">
                            <span>{Object.keys(rowSelection).length} Selected</span>
                        </div>
                    )}

                    {onRefresh && (
                        <button
                            onClick={onRefresh}
                            className="p-2 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-all text-muted-foreground hover:text-foreground"
                            title="Refresh"
                            disabled={loading}
                        >
                            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                        </button>
                    )}
                    {onCreate && (
                        <button
                            onClick={onCreate}
                            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary hover:bg-primary-600 text-white text-sm font-medium shadow-lg shadow-primary/25 hover:shadow-primary/40 transition-all active:scale-95"
                        >
                            <Plus className="w-4 h-4" />
                            <span>Add New</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Search & Filters */}
            {(enableSearch || searchComponent) && (
                <div className="flex flex-col sm:flex-row gap-3">
                    {enableSearch && (
                        <div className="relative flex-1 max-w-sm">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                            <input
                                value={globalFilter ?? ''}
                                onChange={(e) => setGlobalFilter(e.target.value)}
                                placeholder={searchPlaceholder}
                                className="w-full pl-9 pr-4 py-2 rounded-xl bg-white/5 border border-white/10 text-sm focus:bg-white/10 focus:border-primary/50 outline-none transition-all placeholder:text-muted-foreground/50"
                            />
                        </div>
                    )}
                    {searchComponent && <div className="flex-1">{searchComponent}</div>}
                </div>
            )}

            {/* Table Container */}
            <GlassCard className="p-0 overflow-hidden flex flex-col min-h-[400px]">
                <div className="overflow-x-auto custom-scrollbar flex-1 relative">
                    <table className="w-full text-sm text-left border-collapse">
                        <thead className={`text-xs uppercase font-semibold text-[var(--color-foreground-muted)] bg-[var(--color-background-secondary)]/80 border-b border-[var(--color-border)] ${stickyHeader ? 'sticky top-0 z-10 backdrop-blur-xl' : ''}`}>
                            {table.getHeaderGroups().map(headerGroup => (
                                <tr key={headerGroup.id}>
                                    {headerGroup.headers.map(header => (
                                        <th
                                            key={header.id}
                                            className="px-6 py-4 whitespace-nowrap"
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
                        <tbody className="divide-y divide-white/5">
                            {loading ? (
                                // Premium Skeleton Loading Rows
                                Array.from({ length: 5 }).map((_, rowIdx) => (
                                    <tr key={`skeleton-${rowIdx}`} className="border-b border-white/5">
                                        {tableColumns.map((_, colIdx) => (
                                            <td key={`skeleton-${rowIdx}-${colIdx}`} className="px-4 py-3">
                                                <div
                                                    className="h-4 rounded-md bg-gradient-to-r from-white/5 via-white/10 to-white/5 animate-shimmer"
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
                                        <div className="flex flex-col items-center gap-3 opacity-60">
                                            <div className="p-4 rounded-full bg-white/5 text-muted-foreground">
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
                                        className={`group hover:bg-white/5 transition-colors border-b border-white/5 last:border-0 ${row.getIsSelected() ? 'bg-[var(--color-primary)]/10' : ''}`}
                                    >
                                        {row.getVisibleCells().map(cell => (
                                            <td key={cell.id} className={`
                                                ${density === 'compact' ? 'px-2 py-1.5 text-xs' : ''}
                                                ${density === 'normal' ? 'px-4 py-3 text-sm' : ''}
                                                ${density === 'relaxed' ? 'px-6 py-4 text-base' : ''}
                                                text-[var(--color-foreground-muted)] group-hover:text-[var(--color-foreground)] transition-colors overflow-hidden text-ellipsis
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
                <div className="p-4 border-t border-white/10 flex items-center justify-between text-xs text-muted-foreground bg-white/[0.02]">
                    <div className="flex items-center gap-4">
                        <span>
                            Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount() === -1 ? 1 : table.getPageCount()}
                        </span>
                        {Object.keys(rowSelection).length > 0 && (
                            <span className="text-primary">{Object.keys(rowSelection).length} selected</span>
                        )}
                    </div>

                    <div className="flex gap-2">
                        <button
                            onClick={() => handlePageChange(table.getState().pagination.pageIndex - 1)}
                            disabled={!table.getCanPreviousPage()}
                            className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition-all"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                            onClick={() => handlePageChange(table.getState().pagination.pageIndex + 1)}
                            disabled={!table.getCanNextPage()}
                            className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition-all"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </GlassCard>
        </div>
    );
}

