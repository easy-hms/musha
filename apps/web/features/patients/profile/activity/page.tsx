import { Form, Head, Link, router } from '@inertiajs/react';
import { useTable } from '@tanstack/react-table';
import { useMemo, useState } from 'react';
import { ClinicShell } from '../../../../ui/clinic-shell';
import { DataTable } from '../../../../ui/data-table';
import { RowActions } from '../../../../ui/row-actions';
import { DropdownMenuFormItem, DropdownMenuLink } from '../../../../ui/dropdown-menu';
import { Field } from '../../onboarding/fields';
import {
    ActivityTime,
    PatientBreadcrumb,
    activityStatuses,
    type ActivityEntry,
    type PatientIdentity,
} from '../dashboard';
import { clinicTableFeatures, type ClinicColumn } from '../../../../ui/table-features';

interface Filters {
    page: number;
    size: number;
    period: string;
    status: string;
    from: string;
    to: string;
}

interface Props {
    patient: PatientIdentity;
    rows: ActivityEntry[] | null;
    rowCount: number;
    filters: Filters;
    isAppointments: boolean;
    clinicNow: string;
    canViewVisit: boolean;
    recalls: { examId: string; date: string }[] | null;
}

const emptyRows: ActivityEntry[] = [];

export default function PatientActivity({
    patient,
    rows,
    rowCount,
    filters,
    isAppointments,
    clinicNow,
    canViewVisit,
    recalls,
}: Props) {
    const title = isAppointments ? 'Appointments' : 'Visit history';
    const profile = `/patients/${patient.id}`;
    const path = `${profile}/${isAppointments ? 'appointments' : 'visits'}`;
    const [loading, setLoading] = useState(false);
    const columns = useMemo<ClinicColumn<ActivityEntry>[]>(
        () => [
            ...(isAppointments
                ? []
                : [
                      {
                          accessorKey: 'number',
                          header: 'Visit',
                          cell: ({ row }) => {
                              const entry = row.original;
                              return canViewVisit ? (
                                  <Link className="patient-text-link" href={`/visits/${entry.id}`}>
                                      Visit #{entry.number}
                                  </Link>
                              ) : (
                                  `Visit #${entry.number}`
                              );
                          },
                      } satisfies ClinicColumn<ActivityEntry>,
                  ]),
            {
                accessorKey: 'startsAt',
                header: isAppointments ? 'Scheduled for' : 'Checked in',
                cell: ({ row }) => <ActivityTime value={row.original.startsAt} />,
            },
            {
                accessorKey: 'status',
                header: 'Status',
                cell: ({ row }) => (
                    <span className="clinic-badge">{activityStatuses[row.original.status] ?? row.original.status}</span>
                ),
            },
            ...(isAppointments
                ? [
                      {
                          id: 'actions',
                          header: 'Actions',
                          cell: ({ row }) => {
                              const { id, status, startsAt, visitId, visitNumber } = row.original;
                              if (visitId)
                                  return canViewVisit ? (
                                      <Link className="patient-text-link" href={`/visits/${visitId}`}>
                                          Visit #{visitNumber}
                                      </Link>
                                  ) : (
                                      `Visit #${visitNumber}`
                                  );
                              if (status !== 'scheduled' || !startsAt) return '—';
                              const sameDay = startsAt.slice(0, 10) === clinicNow.slice(0, 10);
                              const passed = startsAt < clinicNow;
                              return (
                                  <RowActions label={`Actions for appointment at ${startsAt.replace('T', ' ')}`}>
                                      {sameDay && (
                                          <DropdownMenuFormItem
                                              action={`${path}/${id}/check-in`}
                                              errorField="appointment"
                                          >
                                              Check in
                                          </DropdownMenuFormItem>
                                      )}
                                      <DropdownMenuLink href={`${path}/${id}/reschedule`}>Reschedule</DropdownMenuLink>
                                      {passed ? (
                                          <DropdownMenuFormItem
                                              action={`${path}/${id}/no-show`}
                                              errorField="appointment"
                                              confirmation="Record this appointment as a no-show?"
                                          >
                                              Record no-show
                                          </DropdownMenuFormItem>
                                      ) : (
                                          <DropdownMenuFormItem
                                              action={`${path}/${id}/cancel`}
                                              errorField="appointment"
                                              confirmation="Cancel this appointment?"
                                          >
                                              Cancel booking
                                          </DropdownMenuFormItem>
                                      )}
                                  </RowActions>
                              );
                          },
                      } satisfies ClinicColumn<ActivityEntry>,
                  ]
                : []),
        ],
        [canViewVisit, clinicNow, isAppointments, path],
    );

    const pagination = { pageIndex: filters.page - 1, pageSize: filters.size };
    const table = useTable({
        features: clinicTableFeatures,
        data: rows ?? emptyRows,
        columns,
        getRowId: (entry) => String(entry.id),
        manualPagination: true,
        rowCount,
        enableSorting: false,
        state: { pagination },
        onPaginationChange: (updater) => {
            const next = typeof updater === 'function' ? updater(pagination) : updater;
            router.get(
                path,
                { ...filters, page: next.pageIndex + 1, size: next.pageSize },
                {
                    preserveScroll: true,
                    preserveState: true,
                    onStart: () => setLoading(true),
                    onFinish: () => setLoading(false),
                },
            );
        },
    });

    return (
        <ClinicShell active="patients">
            <Head title={title} />
            <PatientBreadcrumb patient={patient} current={title} />
            <header className="clinic-heading clinic-heading-action">
                <div>
                    <h1 id="activity-title">{title}</h1>
                    <p>
                        {patient.firstName} {patient.lastName} · Patient #{patient.number} · Clinic local time
                    </p>
                </div>
                {isAppointments && !patient.archivedAt && (
                    <Link href={`${path}/new`} className="clinic-button">
                        Schedule appointment
                    </Link>
                )}
            </header>
            {isAppointments && Boolean(recalls?.length) && (
                <section className="clinic-card clinic-stack" aria-labelledby="recall-bookings-title">
                    <h2 id="recall-bookings-title">Recalls to book</h2>
                    <ul className="clinic-stack">
                        {recalls?.map(({ examId, date }) => (
                            <li key={examId} className="clinic-heading-action">
                                <span>
                                    Recommended <time dateTime={date}>{date}</time>
                                </span>
                                <Link className="patient-text-link" href={`${profile}/recalls/${examId}/booking`}>
                                    Book recall
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            <section className="clinic-card" aria-label="Filter results">
                <ActivityFilterForm
                    key={`${path}:${filters.period}:${filters.status}:${filters.from}:${filters.to}`}
                    path={path}
                    filters={filters}
                    isAppointments={isAppointments}
                />
                <DataTable
                    table={table}
                    labelledBy="activity-title"
                    loading={loading}
                    emptyMessage={
                        isAppointments ? 'No appointments match these filters.' : 'No visits match these filters.'
                    }
                    itemNames={
                        isAppointments
                            ? { singular: 'appointment', plural: 'appointments' }
                            : { singular: 'visit', plural: 'visits' }
                    }
                />
            </section>
        </ClinicShell>
    );
}

function ActivityFilterForm({
    path,
    filters,
    isAppointments,
}: {
    path: string;
    filters: Filters;
    isAppointments: boolean;
}) {
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);
    const invalidRange = Boolean(from && to && from > to);
    const statuses = isAppointments
        ? ['scheduled', 'checked_in', 'no_show', 'rescheduled', 'cancelled']
        : ['consulting', 'consultation_completed'];
    return (
        <Form action={path} method="get" className="patient-activity-filters">
            {({ processing }) => (
                <>
                    <input type="hidden" name="size" value={filters.size} />
                    {isAppointments && (
                        <div className="clinic-field">
                            <label htmlFor="period">Time period</label>
                            <select id="period" name="period" defaultValue={filters.period}>
                                <option value="">All appointments</option>
                                <option value="upcoming">Upcoming</option>
                                <option value="past">Previous</option>
                            </select>
                        </div>
                    )}
                    <div className="clinic-field">
                        <label htmlFor="status">Status</label>
                        <select id="status" name="status" defaultValue={filters.status}>
                            <option value="">Any status</option>
                            {statuses.map((status) => (
                                <option key={status} value={status}>
                                    {activityStatuses[status]}
                                </option>
                            ))}
                        </select>
                    </div>
                    <Field
                        name="from"
                        label="From date"
                        type="date"
                        value={from}
                        onChange={(event) => setFrom(event.target.value)}
                    />
                    <Field
                        name="to"
                        label="Through date"
                        type="date"
                        value={to}
                        onChange={(event) => setTo(event.target.value)}
                        error={invalidRange ? 'Choose an end date on or after the start date.' : undefined}
                    />
                    <div className="clinic-actions">
                        <button className="clinic-button" type="submit" disabled={processing || invalidRange}>
                            Apply filters
                        </button>
                        <Link href={path} className="clinic-button clinic-secondary">
                            Clear filters
                        </Link>
                    </div>
                </>
            )}
        </Form>
    );
}
