import { Link } from '@inertiajs/react';
import { RowActions } from '../../ui/row-actions';
import { DropdownMenuFormItem } from '../../ui/dropdown-menu';
import { clinicColumnHelper } from '../../ui/table-features';

export interface PatientRow {
    id: string;
    number: number;
    firstName: string;
    lastName: string;
    birthDate: string;
    activeVisitId: string | null;
    lastVisit: string | null;
    archivedAt: string | null;
    mergedIntoId: string | null;
}

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });
const column = clinicColumnHelper<PatientRow>();

export const patientColumns = column.columns([
    column.accessor((patient) => `${patient.firstName} ${patient.lastName}`, {
        id: 'name',
        header: 'Patient',
        sortFn: 'text',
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
                        #{row.original.number} · Born <DateValue value={row.original.birthDate} />
                    </span>
                </span>
            </span>
        ),
    }),
    column.accessor('number', {
        header: 'Patient number',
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
]);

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
            <DropdownMenuFormItem action={`/patients/${patient.id}/check-in`}>{action}</DropdownMenuFormItem>
        </RowActions>
    );
}
