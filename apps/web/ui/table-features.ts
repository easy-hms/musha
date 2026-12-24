import {
    createColumnHelper,
    createPaginatedRowModel,
    createSortedRowModel,
    metaHelper,
    rowPaginationFeature,
    rowSortingFeature,
    sortFn_alphanumeric,
    sortFn_datetime,
    sortFn_text,
    tableFeatures,
    type CellData,
    type ColumnDef,
    type ReactTable,
    type RowData,
} from '@tanstack/react-table';

// Server tables set manual sorting and pagination, so only the directory tables use these row models.
// Auto sorting resolves only registered functions; these are the ones v8 picked automatically.
export const clinicTableFeatures = tableFeatures({
    rowSortingFeature,
    rowPaginationFeature,
    sortedRowModel: createSortedRowModel(),
    paginatedRowModel: createPaginatedRowModel(),
    sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text, datetime: sortFn_datetime },
    columnMeta: metaHelper<{ className?: string; align?: 'start' | 'end' }>(),
});

export type ClinicTableFeatures = typeof clinicTableFeatures;
export type ClinicTable<TData extends RowData> = ReactTable<ClinicTableFeatures, TData>;
export type ClinicColumn<TData extends RowData, TValue extends CellData = CellData> = ColumnDef<
    ClinicTableFeatures,
    TData,
    TValue
>;

export const clinicColumnHelper = <TData extends RowData>() => createColumnHelper<ClinicTableFeatures, TData>();
