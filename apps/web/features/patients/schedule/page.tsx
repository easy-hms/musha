import { Head, Link, router } from '@inertiajs/react';
import { useTable } from '@tanstack/react-table';
import { useMemo } from 'react';
import { ClinicShell } from '../../../ui/clinic-shell';
import { DataTable } from '../../../ui/data-table';
import { Empty } from '../../../ui/empty';
import { MonthCalendar } from '../../../ui/month-calendar';
import './schedule.css';
import { clinicTableFeatures, type ClinicColumn } from '../../../ui/table-features';

interface Booking {
    id: string;
    patientId: string;
    patientNumber: number;
    firstName: string;
    lastName: string;
    startsAt: string;
    status: string;
}

interface Props {
    rows: Booking[];
    rowCount: number;
    filters: { day: string; page: number; size: number };
    today: string;
    previousDay: string;
    nextDay: string;
    clinicTimezone: string;
    monthCounts: Record<string, number>;
    pageSizes: number[];
}

const statuses: Record<string, string> = {
    scheduled: 'Scheduled',
    checked_in: 'Checked in',
    cancelled: 'Cancelled',
    rescheduled: 'Rescheduled',
    no_show: 'No-show',
};
const dayFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: 'UTC' });
const noBookings: Booking[] = [];

function dayLink(day: string, size: number) {
    return `/appointments?day=${day}&size=${size}`;
}

export default function ClinicSchedule({
    rows,
    rowCount,
    filters,
    today,
    previousDay,
    nextDay,
    clinicTimezone,
    monthCounts,
    pageSizes,
}: Props) {
    const { day, page, size } = filters;
    const columns = useMemo<ClinicColumn<Booking>[]>(
        () => [
            {
                accessorKey: 'startsAt',
                header: 'Time',
                cell: ({ row }) => <time dateTime={row.original.startsAt}>{row.original.startsAt.slice(11)}</time>,
            },
            {
                id: 'patient',
                header: 'Patient',
                cell: ({ row }) => {
                    const { patientId, patientNumber, firstName, lastName } = row.original;
                    return (
                        <Link
                            href={`/patients/${patientId}/appointments?from=${day}&to=${day}`}
                            className="clinic-schedule-patient"
                        >
                            {firstName} {lastName}
                            <span className="clinic-muted"> · #{patientNumber}</span>
                        </Link>
                    );
                },
            },
            {
                accessorKey: 'status',
                header: 'Status',
                cell: ({ row }) => (
                    <span className="clinic-badge">{statuses[row.original.status] ?? row.original.status}</span>
                ),
            },
        ],
        [day],
    );
    const pagination = { pageIndex: page - 1, pageSize: size };
    const table = useTable({
        features: clinicTableFeatures,
        data: rows ?? noBookings,
        columns,
        getRowId: (booking) => String(booking.id),
        rowCount,
        manualPagination: true,
        enableSorting: false,
        state: { pagination },
        onPaginationChange: (updater) => {
            const next = typeof updater === 'function' ? updater(pagination) : updater;
            router.get(
                '/appointments',
                { day, page: next.pageIndex + 1, size: next.pageSize },
                { preserveScroll: true },
            );
        },
    });
    return (
        <ClinicShell active="appointments">
            <Head title="Appointments" />
            <header className="clinic-heading clinic-heading-action">
                <div>
                    <h1>Appointments</h1>
                    <p>Clinic-wide bookings · {clinicTimezone}</p>
                </div>
                <Link className="clinic-button clinic-secondary" href="/patients">
                    Find a patient to book
                </Link>
            </header>
            <div className="clinic-schedule-layout">
                <MonthCalendar
                    selected={day}
                    today={today}
                    counts={monthCounts}
                    hrefForDay={(date) => dayLink(date, size)}
                    footer={
                        <form
                            key={day}
                            action="/appointments"
                            method="get"
                            className="clinic-schedule-date"
                            onSubmit={(event) => {
                                event.preventDefault();
                                const selected = new FormData(event.currentTarget).get('day');
                                if (typeof selected === 'string')
                                    router.get('/appointments', { day: selected, size }, { preserveScroll: true });
                            }}
                        >
                            <div className="clinic-field">
                                <label htmlFor="schedule-date">Jump to date</label>
                                <input
                                    id="schedule-date"
                                    name="day"
                                    type="date"
                                    min="0001-01-01"
                                    max="9999-12-31"
                                    defaultValue={day}
                                    required
                                />
                            </div>
                            <button type="submit" className="clinic-button clinic-secondary">
                                Go
                            </button>
                        </form>
                    }
                />
                <section
                    className="clinic-card clinic-stack clinic-schedule-day-panel"
                    aria-labelledby="clinic-schedule-day"
                >
                    <header className="clinic-schedule-toolbar">
                        <h2 id="clinic-schedule-day">{dayFormat.format(new Date(`${day}T00:00:00Z`))}</h2>
                        <nav className="clinic-actions" aria-label="Schedule days">
                            {previousDay && (
                                <Link
                                    className="clinic-button clinic-secondary clinic-schedule-arrow"
                                    aria-label="Previous day"
                                    href={dayLink(previousDay, size)}
                                    preserveScroll
                                >
                                    <span aria-hidden="true">‹</span>
                                </Link>
                            )}
                            <Link
                                className="clinic-button clinic-secondary"
                                href={dayLink(today, size)}
                                aria-current={day === today ? 'date' : undefined}
                                preserveScroll
                            >
                                Today
                            </Link>
                            {nextDay && (
                                <Link
                                    className="clinic-button clinic-secondary clinic-schedule-arrow"
                                    aria-label="Next day"
                                    href={dayLink(nextDay, size)}
                                    preserveScroll
                                >
                                    <span aria-hidden="true">›</span>
                                </Link>
                            )}
                        </nav>
                    </header>
                    {rowCount > 0 ? (
                        <DataTable
                            table={table}
                            className="clinic-schedule-table"
                            pageSizes={pageSizes}
                            labelledBy="clinic-schedule-day"
                            itemNames={{ singular: 'appointment', plural: 'appointments' }}
                        />
                    ) : (
                        <div className="clinic-schedule-empty-body">
                            <Empty
                                icon="calendar"
                                title="No bookings for this day"
                                description="Choose another day, or open a patient’s record to book an appointment."
                            />
                        </div>
                    )}
                </section>
            </div>
        </ClinicShell>
    );
}
