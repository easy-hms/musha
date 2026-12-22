import { flexRender, type RowData, type SortDirection, type Table } from '@tanstack/react-table';
import { useId } from 'react';
import { Empty } from './empty';

declare module '@tanstack/react-table' {
    interface ColumnMeta<TData extends RowData, TValue> {
        className?: string;
        align?: 'start' | 'end';
    }
}

interface DataTableProps<TData extends RowData> {
    table: Table<TData>;
    labelledBy: string;
    className?: string;
    loading?: boolean;
    emptyMessage?: string;
    error?: { message: string; onRetry?: () => void };
    itemNames?: { singular: string; plural: string };
    pageSizes?: readonly number[];
    paginate?: boolean;
}

const defaultItemNames = { singular: 'row', plural: 'rows' };
const defaultPageSizes = [10, 25, 50];
const cellStyle = 'px-4 py-3 text-start data-[align=end]:text-end';

export function DataTable<TData extends RowData>({
    table,
    labelledBy,
    className,
    loading = false,
    emptyMessage = 'No results.',
    error,
    itemNames = defaultItemNames,
    pageSizes = defaultPageSizes,
    paginate = true,
}: DataTableProps<TData>) {
    const pageSizeId = useId();
    const { pageIndex, pageSize } = table.getState().pagination;
    const rows = table.getRowModel().rows;
    const count = table.getRowCount();
    const first = paginate ? pageIndex * pageSize + 1 : 1;
    const noun = count === 1 ? itemNames.singular : itemNames.plural;

    return (
        <div className={className ? `data-table ${className}` : 'data-table'}>
            <div
                className="overflow-auto border-y border-clinic-line focus-visible:-outline-offset-4"
                role="region"
                aria-labelledby={labelledBy}
                tabIndex={0}
                aria-busy={loading}
            >
                <table className="data-table-grid w-full border-collapse text-sm" aria-labelledby={labelledBy}>
                    <thead className="bg-clinic-canvas text-xs text-clinic-muted">
                        {table.getHeaderGroups().map((group) => (
                            <tr key={group.id}>
                                {group.headers.map((header) => {
                                    const column = header.column;
                                    const sorted = column.getIsSorted();
                                    const meta = column.columnDef.meta;
                                    return (
                                        <th
                                            key={header.id}
                                            colSpan={header.colSpan}
                                            scope={header.subHeaders.length ? 'colgroup' : 'col'}
                                            className={`${cellStyle} font-semibold ${meta?.className ?? ''}`}
                                            data-align={meta?.align}
                                            aria-sort={
                                                sorted ? (sorted === 'asc' ? 'ascending' : 'descending') : undefined
                                            }
                                        >
                                            {!header.isPlaceholder &&
                                                (column.getCanSort() ? (
                                                    <button
                                                        type="button"
                                                        className="inline-flex min-h-6 cursor-pointer items-center gap-1 rounded-sm hover:underline"
                                                        onClick={column.getToggleSortingHandler()}
                                                    >
                                                        {flexRender(column.columnDef.header, header.getContext())}
                                                        <SortIcon direction={sorted} />
                                                    </button>
                                                ) : (
                                                    flexRender(column.columnDef.header, header.getContext())
                                                ))}
                                        </th>
                                    );
                                })}
                            </tr>
                        ))}
                    </thead>
                    <tbody>
                        {rows.map((row) => (
                            <tr
                                key={row.id}
                                className="border-t border-clinic-line focus-within:bg-clinic-canvas hover:bg-clinic-canvas"
                            >
                                {row.getVisibleCells().map((cell) => (
                                    <td
                                        key={cell.id}
                                        className={`${cellStyle} ${cell.column.columnDef.meta?.className ?? ''}`}
                                        data-align={cell.column.columnDef.meta?.align}
                                    >
                                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {!loading && error && (
                <p className="clinic-error p-4" role="alert">
                    {error.message}{' '}
                    {error.onRetry && (
                        <button className="min-h-6 cursor-pointer underline" type="button" onClick={error.onRetry}>
                            Try again
                        </button>
                    )}
                </p>
            )}
            {!loading && !error && !rows.length && <Empty title={emptyMessage} />}
            <footer className="data-table-footer flex flex-wrap items-center justify-between gap-3 p-4">
                <p className="text-sm text-clinic-muted" role="status">
                    {loading
                        ? `Loading ${itemNames.plural}…`
                        : error
                          ? ''
                          : rows.length && paginate
                            ? `Showing ${first}–${first + rows.length - 1} of ${count} ${noun}`
                            : `${rows.length} ${rows.length === 1 ? itemNames.singular : itemNames.plural}`}
                </p>
                {paginate && (
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <label className="text-sm text-clinic-muted" htmlFor={pageSizeId}>
                            Rows per page
                        </label>
                        <select
                            id={pageSizeId}
                            value={pageSize}
                            onChange={(event) =>
                                table.setPagination({ pageIndex: 0, pageSize: Number(event.target.value) })
                            }
                        >
                            {(pageSizes.includes(pageSize)
                                ? pageSizes
                                : [...pageSizes, pageSize].sort((left, right) => left - right)
                            ).map((size) => (
                                <option key={size} value={size}>
                                    {size}
                                </option>
                            ))}
                        </select>
                        <button
                            type="button"
                            className="clinic-button clinic-secondary"
                            disabled={loading || !table.getCanPreviousPage()}
                            onClick={() => table.previousPage()}
                        >
                            Previous
                        </button>
                        <button
                            type="button"
                            className="clinic-button clinic-secondary"
                            disabled={loading || !table.getCanNextPage()}
                            onClick={() => table.nextPage()}
                        >
                            Next
                        </button>
                    </div>
                )}
            </footer>
        </div>
    );
}

function SortIcon({ direction }: { direction: false | SortDirection }) {
    const path =
        direction === 'asc'
            ? 'M8 12V4m-3 3 3-3 3 3'
            : direction === 'desc'
              ? 'M8 4v8m-3-3 3 3 3-3'
              : 'M5.5 12V4M3 6.5 5.5 4 8 6.5m2.5-2.5v8M8 9.5l2.5 2.5L13 9.5';
    return (
        <svg
            className="shrink-0 text-clinic-accent"
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <path d={path} />
        </svg>
    );
}
