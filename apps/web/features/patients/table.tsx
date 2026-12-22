import { Form, Link } from '@inertiajs/react';
import { createColumnHelper } from '@tanstack/react-table';
import { RowActions } from '../../platform/ui/row-actions';

export interface PatientRow {
    id: number;
    firstName: string;
    lastName: string;
    birthDate: string;
    activeVisitId: number | null;
    lastVisit: string | null;
    archivedAt: string | null;
    mergedIntoId: number | null;
}

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });
const column = createColumnHelper<PatientRow>();

export const patientColumns = [
    column.accessor((patient) => `${patient.firstName} ${patient.lastName}`, {
        id: 'name',
        header: 'Patient',
        sortingFn: 'text',
        cell: ({ row, getValue }) => (
            <span className="patient-identity">
                <span className="patient-initials" aria-hidden="true">
                    {row.original.firstName.slice(0, 1)}
                    {row.original.lastName.slice(0, 1)}
                </span>
                <span>
                    <Link className="patient-record-link" href={`/patients/${row.original.id}`}>
                        {getValue()}
                    </Link>
                    <span className="patient-identity-meta clinic-muted">
                        #{row.original.id} · Born <DateValue value={row.original.birthDate} />
                    </span>
                </span>
            </span>
        ),
    }),
    column.accessor('id', {
        header: 'Patient ID',
        meta: { className: 'patient-col-optional' },
        cell: ({ getValue }) => <span className="patient-id">#{getValue()}</span>,
    }),
    column.accessor('birthDate', {
        header: 'Date of birth',
        meta: { className: 'patient-col-optional' },
        cell: ({ getValue }) => <DateValue value={getValue()} />,
    }),
    column.accessor('lastVisit', {
        header: 'Last visit',
        meta: { className: 'patient-col-optional' },
        cell: ({ getValue }) => <DateValue value={getValue()} />,
        sortDescFirst: true,
    }),
    column.display({ id: 'status', header: 'Visit status', cell: ({ row }) => <Status patient={row.original} /> }),
    column.display({
        id: 'actions',
        header: 'Actions',
        meta: { align: 'end' },
        cell: ({ row }) => <PatientActions patient={row.original} />,
    }),
];

function DateValue({ value }: { value: string | null }) {
    return value ? (
        <time dateTime={value}>{dateFormat.format(new Date(`${value}T00:00:00Z`))}</time>
    ) : (
        <span className="clinic-muted">No visits yet</span>
    );
}

function Status({ patient }: { patient: PatientRow }) {
    if (patient.archivedAt) return <span className="clinic-badge">{patient.mergedIntoId ? 'Merged' : 'Archived'}</span>;
    if (patient.activeVisitId) return <span className="clinic-badge">Checked in</span>;
    if (patient.lastVisit) return <span className="patient-status patient-status-seen">Seen before</span>;
    return <span className="patient-status">New patient</span>;
}

function PatientActions({ patient }: { patient: PatientRow }) {
    if (patient.archivedAt)
        return (
            <Link className="patient-text-link" href={`/patients/${patient.id}/maintenance`}>
                View status
            </Link>
        );
    const action = patient.activeVisitId ? 'Open active visit' : 'Check in';
    return (
        <RowActions label={`Actions for ${patient.firstName} ${patient.lastName}, patient ${patient.id}`}>
            <Form action={`/patients/${patient.id}/check-in`} method="post">
                {({ processing }) => (
                    <button type="submit" className="row-actions-item" disabled={processing}>
                        {action}
                    </button>
                )}
            </Form>
        </RowActions>
    );
}
