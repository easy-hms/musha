import { Head, Link } from '@inertiajs/react';
import { useId, type ReactNode } from 'react';
import { ClinicShell } from '../../ui/clinic-shell';

interface Props {
    day: string;
    displayDay: string;
    appointmentWeek: AppointmentDay[];
    actionable: number;
    unpaid: number;
    invoiceRows: { id: string; number: number; visitId: string; currency: string; balanceMinor: number }[];
    invoicePage: number;
    invoicePages: number;
    labCount: number;
    labRows: { visitId: string; visitNumber: number; status: string }[];
    lowStock: number | null;
}

interface AppointmentDay {
    day: string;
    count: number;
}

const weekdayFormat = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' });
const fullDateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'full', timeZone: 'UTC' });

export default function Dashboard({
    day,
    displayDay,
    appointmentWeek,
    actionable,
    unpaid,
    invoiceRows,
    invoicePage,
    invoicePages,
    labCount,
    labRows,
    lowStock,
}: Props) {
    return (
        <ClinicShell active="overview">
            <Head title="Clinic overview" />
            <header className="clinic-heading">
                <p className="clinic-eyebrow">Clinic home</p>
                <h1>Clinic overview</h1>
                <p>
                    <time dateTime={day}>{displayDay}</time> · An overview of today’s schedule and work that needs
                    attention.
                </p>
            </header>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Summary
                    title="Today’s appointments"
                    count={appointmentWeek[0].count}
                    description="Scheduled and checked-in bookings today."
                >
                    <Link className="clinic-link" href={`/appointments?day=${day}`}>
                        Open today’s schedule
                    </Link>
                </Summary>
                <Summary
                    title="Visits needing action"
                    count={actionable}
                    description="Visits with consultation, dispensing, manual lab work or handover to do."
                >
                    <Link className="clinic-link" href="/visits">
                        Open visit queue
                    </Link>
                </Summary>
                {lowStock !== null && (
                    <Summary
                        title="Low-stock frames"
                        count={lowStock}
                        description="Frames with available units at or below their alert threshold."
                    >
                        <Link className="clinic-link" href="/administration/catalog?stock=low">
                            Review low stock
                        </Link>
                    </Summary>
                )}
            </div>
            <AppointmentOutlook days={appointmentWeek} />
            <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
                <Summary title="Unpaid invoices" count={unpaid} description="Open invoices with a balance due.">
                    {invoiceRows.length ? (
                        <ul className="divide-y divide-clinic-line">
                            {invoiceRows.map((invoice) => (
                                <li key={invoice.id} className="flex flex-wrap justify-between gap-2 py-2">
                                    <Link
                                        className="clinic-link"
                                        href={`/visits/${invoice.visitId}/dispensing-billing?section=invoice`}
                                    >
                                        Invoice #{invoice.number}
                                    </Link>
                                    <span className="tabular-nums">
                                        {new Intl.NumberFormat(undefined, {
                                            style: 'currency',
                                            currency: invoice.currency,
                                        }).format(invoice.balanceMinor / 100)}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-clinic-muted">No outstanding balances.</p>
                    )}
                    {invoicePages > 1 && (
                        <nav aria-label="Unpaid invoice pages" className="mt-3 flex flex-wrap gap-3">
                            {invoicePage > 1 && (
                                <Link
                                    href={`/dashboard?invoicePage=${invoicePage - 1}`}
                                    className="clinic-link"
                                    preserveScroll
                                >
                                    Previous
                                </Link>
                            )}
                            <span>
                                Page {invoicePage} of {invoicePages}
                            </span>
                            {invoicePage < invoicePages && (
                                <Link
                                    href={`/dashboard?invoicePage=${invoicePage + 1}`}
                                    className="clinic-link"
                                    preserveScroll
                                >
                                    Next
                                </Link>
                            )}
                        </nav>
                    )}
                </Summary>
                <Summary
                    title="Lab exceptions"
                    count={labCount}
                    description="Remakes and cancelled lab jobs with an active dispensing order."
                >
                    {labRows.length ? (
                        <ul className="mb-3 divide-y divide-clinic-line">
                            {labRows.map((order) => (
                                <li key={order.visitId} className="flex flex-wrap justify-between gap-2 py-2">
                                    <Link className="clinic-link" href={`/visits/${order.visitId}/lab`}>
                                        Visit #{order.visitNumber}
                                    </Link>
                                    <span>{order.status === 'remake' ? 'Remake needed' : 'Lab job cancelled'}</span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="mb-3 text-clinic-muted">No lab exceptions to resolve.</p>
                    )}
                    <Link className="clinic-link" href="/lab">
                        Open lab queue
                    </Link>
                </Summary>
            </div>
        </ClinicShell>
    );
}

function AppointmentOutlook({ days }: { days: AppointmentDay[] }) {
    const heading = useId();
    const maxCount = Math.max(1, ...days.map(({ count }) => count));
    return (
        <section className="clinic-card mt-4" aria-labelledby={heading}>
            <h2 id={heading}>Appointments over the next 7 days</h2>
            <p className="text-sm text-clinic-muted">
                Scheduled and checked-in bookings. Select a day to open its schedule.
            </p>
            <ul className="mt-3 grid grid-cols-7 gap-1 sm:gap-3">
                {days.map(({ day, count }, index) => {
                    const date = new Date(`${day}T00:00:00Z`);
                    const label = `${fullDateFormat.format(date)}: ${count} ${count === 1 ? 'appointment' : 'appointments'}`;
                    return (
                        <li key={day} className="min-w-0">
                            <Link
                                className={`grid justify-items-center gap-1 rounded-lg px-0.5 py-2 text-center text-clinic-ink hover:bg-clinic-soft focus-visible:ring-2 focus-visible:ring-clinic-accent sm:px-2 ${index === 0 ? 'bg-clinic-soft' : ''}`}
                                href={`/appointments?day=${day}`}
                                aria-label={label}
                            >
                                <span
                                    className="flex h-20 w-full items-end justify-center border-b border-clinic-line"
                                    aria-hidden="true"
                                >
                                    <span
                                        className="w-3/5 max-w-14 rounded-t bg-clinic-accent"
                                        style={{ height: `${(count / maxCount) * 100}%` }}
                                    />
                                </span>
                                <span className="text-sm font-semibold tabular-nums">{count}</span>
                                <time dateTime={day} className="grid text-xs leading-tight text-clinic-muted">
                                    <span>{index === 0 ? 'Today' : weekdayFormat.format(date)}</span>
                                    <span>{date.getUTCDate()}</span>
                                </time>
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

function Summary({
    title,
    count,
    description,
    children,
}: {
    title: string;
    count: number;
    description: string;
    children: ReactNode;
}) {
    const heading = useId();
    return (
        <section className="clinic-card grid content-start gap-2" aria-labelledby={heading}>
            <h2 id={heading}>{title}</h2>
            <p className="text-2xl font-semibold tabular-nums">{count}</p>
            <p className="text-sm text-clinic-muted">{description}</p>
            <div className="mt-2 text-sm">{children}</div>
        </section>
    );
}
