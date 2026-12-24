import { Head, Link, useRemember } from '@inertiajs/react';
import { useTable, type PaginationState, type SortingState } from '@tanstack/react-table';
import { useMemo } from 'react';
import { ClinicShell } from '../../../ui/clinic-shell';
import { DataTable } from '../../../ui/data-table';
import { TablePage } from '../../../ui/table-page';
import { usePrivateTablePage } from '../../../ui/use-private-table-page';
import { emptyVisitFilters, visitFilterLabels, VisitSearch, type VisitFilters } from './filters';
import { visitColumns, type VisitRow } from './table';
import './queue.css';
import { clinicTableFeatures } from '../../../ui/table-features';

interface Props {
    queue: { rows: VisitRow[]; rowCount: number };
    summary: { total: number; consulting: number; completed: number };
    canConsult: boolean;
}

const defaultSort: SortingState = [{ id: 'checkedIn', desc: true }];
const defaultPage: PaginationState = { pageIndex: 0, pageSize: 10 };
const noRows: VisitRow[] = [];

export default function Queue({ queue, summary, canConsult }: Props) {
    const [filters, setFilters] = useRemember(emptyVisitFilters, 'visits:filters');
    const [sorting, setSorting] = useRemember(defaultSort, 'visits:sorting');
    const [pagination, setPagination] = useRemember(defaultPage, 'visits:pagination');
    const columns = useMemo(() => visitColumns(canConsult), [canConsult]);
    const sort = sorting[0] ?? defaultSort[0];
    const hasFilters = visitFilterLabels(filters).length > 0;
    const isDefault =
        !hasFilters &&
        sort.id === 'checkedIn' &&
        sort.desc &&
        pagination.pageIndex === 0 &&
        pagination.pageSize === defaultPage.pageSize;
    const { result, loading, failed, retry } = usePrivateTablePage(
        '/visits/query',
        queue,
        isDefault
            ? undefined
            : {
                  page: pagination.pageIndex + 1,
                  size: pagination.pageSize,
                  sort: sort.id,
                  desc: sort.desc,
                  stage: filters.stage,
                  patientName: filters.patientName || undefined,
                  visitNumber: filters.visitNumber || undefined,
                  from: filters.from || undefined,
                  to: filters.to || undefined,
              },
    );

    function resetPage() {
        setPagination((page) => ({ ...page, pageIndex: 0 }));
    }

    function applyFilters(next: VisitFilters) {
        setFilters(next);
        resetPage();
    }

    const table = useTable({
        features: clinicTableFeatures,
        data: result?.rows ?? noRows,
        columns,
        getRowId: (visit) => String(visit.id),
        rowCount: result?.rowCount ?? 0,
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
        <ClinicShell active="visits">
            <Head title="Visits" />
            <TablePage
                eyebrow="Clinic operations"
                title="Visits"
                description="Follow checked-in patients from consultation to completion."
                action={
                    <Link href="/patients" className="clinic-button">
                        Check in a patient
                    </Link>
                }
                totalsLabel="Visit totals"
                totals={[
                    { label: 'All visits', value: summary.total },
                    { label: 'In consultation', value: summary.consulting },
                    { label: 'Completed', value: summary.completed },
                ]}
                tableTitle="Visit queue"
                tableTitleId="queue-title"
                tableDescription="Browse active and completed visits. Check-in times are shown in clinic local time."
            >
                <VisitSearch applied={filters} onApply={applyFilters} />
                <DataTable
                    table={table}
                    labelledBy="queue-title"
                    className="visit-queue-table"
                    loading={loading}
                    itemNames={{ singular: 'visit', plural: 'visits' }}
                    emptyMessage={
                        hasFilters
                            ? 'No visits match these filters.'
                            : 'The queue is empty. Check in a patient to start a consultation.'
                    }
                    error={failed ? { message: 'Couldn’t load visits.', onRetry: retry } : undefined}
                />
            </TablePage>
        </ClinicShell>
    );
}
