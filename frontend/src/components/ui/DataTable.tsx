// [2026-05-03] engineer@sistem.id
// CHANGE  : Implemented true column-level styling and structural grid integrity.
// REASON  : Resolve the 'div-heavy' visual inconsistency and ensure vertical borders span full row height.
// IMPACT  : All DataTables across the system; improves architectural clarity and alignment.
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
} from '@tanstack/react-table';
import { 
    ChevronLeft, 
    ChevronRight, 
    Search, 
    Plus, 
    RefreshCw,
    ArrowUp,
    ArrowDown,
    FileX2,
    Trash2,
    Pencil
} from 'lucide-react';
import { IconArrowsSort as ArrowsSort } from '@tabler/icons-react';
import { Button } from './Button';
import { Input } from './Input';
import { Checkbox } from './Checkbox';
import { cn } from '@/lib/utils';

export interface Column<T> {
    header: string;
    accessorKey?: keyof T;
    cell?: (item: T) => React.ReactNode;
    sortable?: boolean;
    width?: string;
    className?: string; // Additional classes for td/th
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
    enableSearch?: boolean;
    searchPlaceholder?: string;
    searchComponent?: React.ReactNode;
    emptyIcon?: React.ReactNode;
    emptyTitle?: string;
    emptyDescription?: string;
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
    _selectedRows = [],
    density = 'normal',
    actions,
}: DataTableProps<T>) {
    const [sorting, setSorting] = useState<SortingState>([]);
    const [globalFilter, setGlobalFilter] = useState('');
    const [rowSelection, setRowSelection] = useState({});

    const tableColumns = React.useMemo<ColumnDef<T>[]>(() => {
        const baseCols: ColumnDef<T>[] = [];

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
            meta: { className: col.className }
        })));

        if (actions || onEdit || onDelete) {
            baseCols.push({
                id: 'actions',
                header: 'Actions',
                cell: ({ row }) => (
                    <div className="flex items-center justify-end gap-2 px-2">
                        {actions ? actions(row.original) : (
                            <div className="flex items-center gap-1">
                                {onEdit && (
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => onEdit(row.original)}
                                        className="h-8 w-8 text-foreground-muted hover:text-primary hover:bg-primary/10"
                                    >
                                        <Pencil className="w-4 h-4" />
                                    </Button>
                                )}
                                {onDelete && (
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => onDelete(row.original)}
                                        className="h-8 w-8 text-foreground-muted hover:text-destructive hover:bg-destructive/10"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </Button>
                                )}
                            </div>
                        )}
                    </div>
                ),
            });
        }

        return baseCols;
    }, [columns, onEdit, onDelete, enableRowSelection, actions]);

    const isClientSide = clientSidePagination || (!onPageChange && !totalCount);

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
        getRowId: (row) => String(row.id),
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

    useEffect(() => {
        if (!onSelectionChange) return;
        const selectedItems = table.getSelectedRowModel().rows.map(row => row.original);
        onSelectionChange(selectedItems);
    }, [rowSelection, table, onSelectionChange]);

    const handlePageChange = (newPageIdx: number) => {
        if (onPageChange) {
            onPageChange(newPageIdx + 1);
        } else if (isClientSide) {
            table.setPageIndex(newPageIdx);
        }
    };

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 px-1">
                <div className="flex flex-col gap-1">
                    <div className="text-lg font-black tracking-tight text-foreground uppercase">{title}</div>
                </div>

                <div className="flex items-center gap-2">
                    {onRefresh && (
                        <Button
                            variant="outline"
                            size="icon"
                            onClick={onRefresh}
                            className="h-8 w-8 bg-zinc-900 border-border hover:bg-zinc-800"
                            disabled={loading}
                        >
                            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
                        </Button>
                    )}
                    {onCreate && (
                        <Button onClick={onCreate} className="h-8 text-xs font-bold uppercase tracking-widest px-4">
                            <Plus className="w-3.5 h-3.5 mr-2" />
                            Add Asset
                        </Button>
                    )}
                </div>
            </div>

            {(enableSearch || searchComponent) && (
                <div className="flex flex-col sm:flex-row gap-4 items-center">
                    {enableSearch && (
                        <div className="relative flex-1 w-full sm:max-w-md group">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground-muted/80 group-focus-within:text-primary transition-colors" />
                            <Input
                                value={globalFilter ?? ''}
                                onChange={(e) => setGlobalFilter(e.target.value)}
                                placeholder={searchPlaceholder}
                                className="pl-10 bg-zinc-900 border-border focus:bg-zinc-800 transition-all h-9 text-xs font-bold uppercase tracking-widest rounded-none"
                            />
                        </div>
                    )}
                    {searchComponent && <div className="flex-1">{searchComponent}</div>}
                </div>
            )}

            <div className="rounded-none bg-zinc-950 border border-border overflow-hidden flex flex-col shadow-none">
                <div className="overflow-x-auto custom-scrollbar relative">
                    <table className="w-full text-sm text-left border-collapse">
                        <thead className={cn(
                            "text-[10px] uppercase font-black tracking-[0.2em] text-zinc-400 bg-zinc-900 border-b border-border",
                            stickyHeader && "sticky top-0 z-10"
                        )}>
                            {table.getHeaderGroups().map(headerGroup => (
                                <tr key={headerGroup.id}>
                                    {headerGroup.headers.map(header => {
                                        const meta = header.column.columnDef.meta as { className?: string };
                                        return (
                                            <th
                                                key={header.id}
                                                className={cn(
                                                    header.id === 'select' ? 'px-4' : 'px-6',
                                                    density === 'compact' ? 'py-2' : density === 'relaxed' ? 'py-6' : 'py-4',
                                                    'whitespace-nowrap align-middle',
                                                    meta?.className
                                                )}
                                                style={{ width: header.getSize() !== 150 ? header.getSize() : undefined }}
                                            >
                                                {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                            </th>
                                        );
                                    })}
                                </tr>
                            ))}
                        </thead>
                        <tbody className="divide-y divide-border/40">
                            {loading ? (
                                Array.from({ length: 5 }).map((_, i) => (
                                    <tr key={i} className="border-b border-border/20">
                                        {tableColumns.map((_, j) => (
                                            <td key={j} className={cn(
                                                "px-6",
                                                density === 'compact' ? 'py-2' : density === 'relaxed' ? 'py-6' : 'py-4'
                                            )}>
                                                <div className="h-4 bg-zinc-900 animate-pulse w-full rounded-none" />
                                            </td>
                                        ))}
                                    </tr>
                                ))
                            ) : table.getRowModel().rows.length === 0 ? (
                                <tr>
                                    <td colSpan={tableColumns.length} className="px-6 py-20 text-center">
                                        <div className="flex flex-col items-center gap-3 opacity-40">
                                            {emptyIcon || <FileX2 className="w-8 h-8" />}
                                            <div className="flex flex-col gap-1">
                                                <div className="text-[10px] font-black uppercase tracking-widest text-foreground">{emptyTitle}</div>
                                                <div className="text-[9px] font-bold uppercase tracking-widest text-foreground-muted">{emptyDescription}</div>
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                table.getRowModel().rows.map(row => (
                                    <tr
                                        key={row.id}
                                        className={cn(
                                            "group transition-colors border-b border-border/20 last:border-0",
                                            row.getIsSelected() ? "bg-primary/5" : "hover:bg-zinc-900/50"
                                        )}
                                    >
                                        {row.getVisibleCells().map((cell, i) => {
                                            const meta = cell.column.columnDef.meta as { className?: string };
                                            return (
                                                <td
                                                    key={cell.id}
                                                    className={cn(
                                                        cell.column.id === 'select' ? 'px-4' : 'px-6',
                                                        density === 'compact' ? 'py-2' : density === 'relaxed' ? 'py-6' : 'py-4',
                                                        'align-middle relative transition-colors',
                                                        meta?.className
                                                    )}
                                                >
                                                    {i === 0 && row.getIsSelected() && (
                                                        <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />
                                                    )}
                                                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                <div className="p-4 border-t border-border flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-foreground-muted/90 bg-zinc-900/50">
                    <div>
                        Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}
                    </div>
                    <div className="flex gap-1">
                        <Button
                            variant="outline"
                            size="icon"
                            onClick={() => handlePageChange(table.getState().pagination.pageIndex - 1)}
                            disabled={!table.getCanPreviousPage()}
                            className="h-7 w-7 bg-zinc-900 border-border"
                        >
                            <ChevronLeft className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                            variant="outline"
                            size="icon"
                            onClick={() => handlePageChange(table.getState().pagination.pageIndex + 1)}
                            disabled={!table.getCanNextPage()}
                            className="h-7 w-7 bg-zinc-900 border-border"
                        >
                            <ChevronRight className="w-3.5 h-3.5" />
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}


