import { Head, Link, useRemember } from '@inertiajs/react';
import { useTable, type SortingState } from '@tanstack/react-table';
import { useMemo } from 'react';
import { ClinicShell } from '../../../ui/clinic-shell';
import { DataTable } from '../../../ui/data-table';
import { TablePage } from '../../../ui/table-page';
import { usePrivateTablePage } from '../../../ui/use-private-table-page';
import { labStatus } from '../fulfillment-panel';
import { emptyLabFilters, labFilterLabels, LabSearch, type LabFilters } from './filters';
import { clinicTableFeatures, type ClinicColumn } from '../../../ui/table-features';

interface Row {
    id: string;
    number: number;
    visitId: string;
    visitNumber: number;
    frame: string;
    lens: string;
    submittedAt: string;
    submittedLocal: string;
    handedOverAt: string | null;
    fulfillmentStatus: string;
}
interface Props {
    rows: Row[];
    rowCount: number;
    paging: { page: number; size: number };
    summary: { total: number; today: number; recent: number };
}

const displayTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
const columns: ClinicColumn<Row>[] = [
    {
        accessorKey: 'number',
        header: 'Order',
        cell: ({ row }) => (
            <Link
                className="font-semibold underline underline-offset-2"
                href={`/visits/${row.original.visitId}/lab?order=${row.original.id}`}
            >
                Lab order #{row.original.number}
            </Link>
        ),
    },
    { accessorKey: 'visitNumber', header: 'Visit', cell: ({ row }) => `#${row.original.visitNumber}` },
    {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => (
            <span className="clinic-badge">{labStatus(row.original.fulfillmentStatus, row.original.handedOverAt)}</span>
        ),
    },
    {
        id: 'products',
        header: 'Frame and lenses',
        cell: ({ row }) => (
            <>
                <div>{row.original.frame}</div>
                <div className="clinic-muted">{row.original.lens}</div>
            </>
        ),
    },
    {
        accessorKey: 'submittedAt',
        header: 'Submitted',
        cell: ({ row }) => (
            <time dateTime={row.original.submittedAt}>
                {displayTime.format(new Date(`${row.original.submittedLocal}Z`))}
            </time>
        ),
    },
];

const defaultSort: SortingState = [{ id: 'submittedAt', desc: true }];
const noRows: Row[] = [];

export default function LabQueue({ rows, rowCount, paging, summary }: Props) {
    const [filters, setFilters] = useRemember(emptyLabFilters, 'lab:filters');
    const [sorting, setSorting] = useRemember(defaultSort, 'lab:sorting');
    const [pagination, setPagination] = useRemember(
        { pageIndex: paging.page - 1, pageSize: paging.size },
        'lab:pagination',
    );
    const initial = useMemo(() => ({ rows, rowCount }), [rows, rowCount]);
    const sort = sorting[0] ?? defaultSort[0];
    const hasFilters = labFilterLabels(filters).length > 0;
    const isInitial =
        !hasFilters &&
        sort.id === 'submittedAt' &&
        sort.desc &&
        pagination.pageIndex === paging.page - 1 &&
        pagination.pageSize === paging.size;
    const { result, loading, failed, retry } = usePrivateTablePage(
        '/lab/query',
        initial,
        isInitial
            ? undefined
            : {
                  page: pagination.pageIndex + 1,
                  size: pagination.pageSize,
                  sort: sort.id,
                  desc: sort.desc,
                  number: filters.number || undefined,
                  visitNumber: filters.visitNumber || undefined,
                  frame: filters.frame || undefined,
                  lens: filters.lens || undefined,
                  from: filters.from || undefined,
                  to: filters.to || undefined,
              },
    );

    function resetPage() {
        setPagination((page) => ({ ...page, pageIndex: 0 }));
    }

    function applyFilters(next: LabFilters) {
        setFilters(next);
        resetPage();
    }

    const table = useTable({
        features: clinicTableFeatures,
        data: result?.rows ?? noRows,
        columns,
        rowCount: result?.rowCount ?? 0,
        getRowId: (row) => String(row.id),
        manualPagination: true,
        manualSorting: true,
        enableMultiSort: false,
        enableSortingRemoval: false,
        state: { pagination, sorting },
        onPaginationChange: setPagination,
        onSortingChange: (updater) => {
            setSorting(updater);
            resetPage();
        },
    });

    return (
        <ClinicShell active="lab">
            <Head title="Lab queue" />
            <TablePage
                eyebrow="Optical dispensing"
                title="Lab queue"
                description="Track submitted orders in the clinic’s local lab workflow. Orders are added from dispensing, not from this queue."
                totalsLabel="Lab queue totals"
                totals={[
                    { label: 'Total submitted', value: summary.total },
                    { label: 'Submitted today', value: summary.today },
                    { label: 'Last 7 days', value: summary.recent },
                ]}
                tableTitle="Submitted lab orders"
                tableTitleId="lab-orders-title"
                tableDescription="Combine filters to narrow the queue. Submission times are shown in clinic local time."
            >
                <LabSearch applied={filters} onApply={applyFilters} />
                <DataTable
                    table={table}
                    labelledBy="lab-orders-title"
                    loading={loading}
                    emptyMessage={
                        hasFilters
                            ? 'No lab orders match these filters.'
                            : 'No orders have been submitted to the lab queue.'
                    }
                    itemNames={{ singular: 'lab order', plural: 'lab orders' }}
                    error={failed ? { message: 'Couldn’t load lab orders.', onRetry: retry } : undefined}
                />
            </TablePage>
        </ClinicShell>
    );
}
