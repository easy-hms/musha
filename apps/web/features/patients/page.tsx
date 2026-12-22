import { Head, Link, useRemember } from '@inertiajs/react';
import { getCoreRowModel, useReactTable, type PaginationState, type SortingState } from '@tanstack/react-table';
import { ClinicShell } from '../../platform/clinic-shell';
import { DataTable } from '../../platform/ui/data-table';
import { TablePage } from '../../platform/ui/table-page';
import { usePrivateTablePage } from '../../platform/ui/use-private-table-page';
import { markDirectoryEntry } from './onboarding/navigation';
import { emptyFilters, filterLabels, PatientSearch, type PatientFilters } from './search';
import { patientColumns, type PatientRow } from './table';
import './patients.css';

interface DirectoryPage {
    rows: PatientRow[];
    rowCount: number;
}

interface Props {
    directory: DirectoryPage;
    summary: { total: number; checkedIn: number; new: number };
}

const defaultSort: SortingState = [{ id: 'id', desc: true }];
const defaultPage: PaginationState = { pageIndex: 0, pageSize: 10 };
const noRows: PatientRow[] = [];

export default function Patients({ directory, summary }: Props) {
    const [filters, setFilters] = useRemember(emptyFilters, 'patients:filters');
    const [sorting, setSorting] = useRemember(defaultSort, 'patients:sorting');
    const [pagination, setPagination] = useRemember(defaultPage, 'patients:pagination');
    const sort = sorting[0] ?? defaultSort[0];
    const hasFilters = filterLabels(filters).length > 0;
    const isDefault =
        !hasFilters &&
        sort.id === 'id' &&
        sort.desc &&
        pagination.pageIndex === 0 &&
        pagination.pageSize === defaultPage.pageSize;
    const { result, loading, failed, retry } = usePrivateTablePage(
        '/patients/query',
        directory,
        isDefault
            ? undefined
            : {
                  page: pagination.pageIndex + 1,
                  size: pagination.pageSize,
                  sort: sort.id,
                  desc: sort.desc,
                  status: filters.status,
                  search: filters.name || undefined,
                  patientId: filters.patientId || undefined,
                  birthDate: filters.birthDate || undefined,
                  lastVisitFrom: filters.lastVisitFrom || undefined,
                  lastVisitTo: filters.lastVisitTo || undefined,
              },
    );

    function resetPage() {
        setPagination((page) => ({ ...page, pageIndex: 0 }));
    }

    function applyFilters(next: PatientFilters) {
        setFilters(next);
        resetPage();
    }

    const table = useReactTable({
        data: result?.rows ?? noRows,
        columns: patientColumns,
        getCoreRowModel: getCoreRowModel(),
        getRowId: (patient) => String(patient.id),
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
        <ClinicShell active="patients">
            <Head title="Patients" />
            <TablePage
                eyebrow="Patient intake"
                title="Patients"
                description="Find patient records and start or reopen an active visit."
                action={
                    <Link className="clinic-button" href="/patients/new" onSuccess={markDirectoryEntry}>
                        <span aria-hidden="true">＋</span> New patient
                    </Link>
                }
                totalsLabel="Patient directory totals"
                totals={[
                    { label: 'Total patients', value: summary.total },
                    { label: 'Currently checked in', value: summary.checkedIn },
                    { label: 'No previous visits', value: summary.new },
                ]}
                tableTitle="Patient directory"
                tableTitleId="directory-title"
                tableDescription="Combine filters to narrow down the directory."
            >
                <PatientSearch applied={filters} onApply={applyFilters} />
                <DataTable
                    table={table}
                    labelledBy="directory-title"
                    className="patient-directory-table"
                    loading={loading}
                    itemNames={{ singular: 'patient', plural: 'patients' }}
                    emptyMessage={hasFilters ? 'No patients match these filters.' : 'No patients on this page.'}
                    error={
                        failed
                            ? {
                                  message: 'Couldn’t load patients.',
                                  onRetry: retry,
                              }
                            : undefined
                    }
                />
            </TablePage>
        </ClinicShell>
    );
}
