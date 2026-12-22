import { Head, Link } from '@inertiajs/react';
import { useId, type ReactNode } from 'react';
import { ClinicShell } from '../../platform/clinic-shell';

interface Props {
    day: string;
    displayDay: string;
    appointments: number;
    actionable: number;
    unpaid: number;
    invoiceRows: { id: number; visitId: number; currency: string; balanceMinor: number }[];
    invoicePage: number;
    invoicePages: number;
    labCount: number;
    labRows: { visitId: number; status: string }[];
    lowStock: number | null;
}

export default function Dashboard({
    day,
    displayDay,
    appointments,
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
                    count={appointments}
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
                                        Invoice #{invoice.id}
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
                                        Visit #{order.visitId}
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
