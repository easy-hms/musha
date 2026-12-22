import { Head, Link, useRemember } from '@inertiajs/react';
import { getCoreRowModel, useReactTable, type PaginationState, type SortingState } from '@tanstack/react-table';
import { useMemo } from 'react';
import { ClinicShell } from '../../../platform/clinic-shell';
import { DataTable } from '../../../platform/ui/data-table';
import { usePrivateTablePage } from '../../../platform/ui/use-private-table-page';
import { emptyVisitFilters, visitFilterLabels, VisitSearch, type VisitFilters } from './filters';
import { visitColumns, type VisitRow } from './table';
import './queue.css';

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
                  visitId: filters.visitId || undefined,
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

    const table = useReactTable({
        data: result?.rows ?? noRows,
        columns,
        getCoreRowModel: getCoreRowModel(),
        getRowId: (visit) => String(visit.id),
        rowCount: result?.rowCount ?? 0,
        manualPagination: true,
        manualSorting: true,
        manualFiltering: true,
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
            <header className="clinic-heading clinic-heading-action">
                <div>
                    <p className="clinic-eyebrow">Clinic operations</p>
                    <h1>Visits</h1>
                    <p>Follow checked-in patients from consultation to completion.</p>
                </div>
                <Link href="/patients" className="clinic-button">
                    Check in a patient
                </Link>
            </header>
            <dl className="visit-metrics" aria-label="Visit totals">
                <div>
                    <dt>All visits</dt>
                    <dd>{summary.total}</dd>
                </div>
                <div>
                    <dt>In consultation</dt>
                    <dd>{summary.consulting}</dd>
                </div>
                <div>
                    <dt>Completed</dt>
                    <dd>{summary.completed}</dd>
                </div>
            </dl>
            <section className="clinic-card visit-queue">
                <header className="visit-toolbar">
                    <h2 id="queue-title">Visit queue</h2>
                    <p className="clinic-muted">
                        Browse active and completed visits. Check-in times are shown in clinic local time.
                    </p>
                </header>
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
            </section>
        </ClinicShell>
    );
}
