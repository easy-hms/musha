import { Link } from '@inertiajs/react';
import { RowActions } from '../../../ui/row-actions';
import { DropdownMenuLink } from '../../../ui/dropdown-menu';
import { progressLabel } from '../progress';
import { stages } from './filters';
import { type ClinicColumn } from '../../../ui/table-features';

export interface VisitRow {
    progress: string;
    id: string;
    number: number;
    stage: string;
    patientId: string | null;
    patientNumber: number | null;
    firstName: string | null;
    lastName: string | null;
    checkedIn: string | null;
}

const clock = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });

function CheckInTime({ value }: { value: string | null }) {
    return value ? <time dateTime={value}>{clock.format(new Date(`${value}Z`))}</time> : 'Not recorded';
}

function patientName(visit: VisitRow) {
    return [visit.firstName, visit.lastName].filter(Boolean).join(' ') || 'Patient not linked';
}

function VisitActions({ visit, canConsult }: { visit: VisitRow; canConsult: boolean }) {
    const canBill = visit.patientId != null && ['consulting', 'consultation_completed'].includes(visit.stage);
    if (!canConsult && !canBill) return null;
    return (
        <RowActions label={`Actions for visit #${visit.number} for ${patientName(visit)}`}>
            {canConsult && <DropdownMenuLink href={`/visits/${visit.id}`}>Open visit</DropdownMenuLink>}
            {canBill && (
                <DropdownMenuLink href={`/visits/${visit.id}/dispensing-billing`}>
                    Dispensing &amp; billing
                </DropdownMenuLink>
            )}
        </RowActions>
    );
}

export function visitColumns(canConsult: boolean): ClinicColumn<VisitRow>[] {
    return [
        {
            id: 'name',
            accessorFn: patientName,
            header: 'Patient',
            cell: ({ row }) => {
                const visit = row.original;
                const name = patientName(visit);
                return (
                    <div className="visit-identity">
                        {visit.patientId ? (
                            <Link className="visit-patient-link" href={`/patients/${visit.patientId}`}>
                                {name}
                            </Link>
                        ) : (
                            name
                        )}
                        <div className="visit-identity-meta clinic-muted">
                            #{visit.number} · <CheckInTime value={visit.checkedIn} />
                        </div>
                    </div>
                );
            },
        },
        {
            accessorKey: 'number',
            header: 'Visit number',
            meta: { className: 'visit-col-optional' },
            cell: ({ row }) => <span className="clinic-muted">#{row.original.number}</span>,
        },
        {
            accessorKey: 'stage',
            header: 'Workflow status',
            enableSorting: false,
            cell: ({ row }) => (
                <span className="clinic-badge visit-stage" data-stage={row.original.stage}>
                    {progressLabel(row.original.progress) ?? stages[row.original.stage] ?? row.original.stage}
                </span>
            ),
        },
        {
            accessorKey: 'checkedIn',
            header: 'Checked in',
            meta: { className: 'visit-col-optional' },
            cell: ({ row }) => <CheckInTime value={row.original.checkedIn} />,
        },
        {
            id: 'action',
            header: 'Actions',
            enableSorting: false,
            meta: { align: 'end' },
            cell: ({ row }) => <VisitActions visit={row.original} canConsult={canConsult} />,
        },
    ];
}
