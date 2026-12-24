import { Form, Head, Link } from '@inertiajs/react';
import { useTable } from '@tanstack/react-table';
import { useMemo, useState } from 'react';
import { ClinicShell, focusFormError } from '../../../ui/clinic-shell';
import { DataTable } from '../../../ui/data-table';
import { clinicTableFeatures, type ClinicColumn } from '../../../ui/table-features';

const endpoint = '/administration/cash-reconciliation';
const cashPattern = '[0-9]{1,7}(\\.[0-9]{1,2})?';

interface Entry {
    id: string;
    invoiceId: string;
    invoiceNumber: number;
    visitId: string;
    amountMinor: number;
    kind: 'payment' | 'refund';
    actor: string;
    voided: boolean;
    localTime: string;
}

interface Count {
    id: string;
    openingMinor: number;
    receivedMinor: number;
    refundedMinor: number;
    countedMinor: number;
    note: string;
    actor: string;
    localTime: string;
}

interface Props {
    filter: { day: string; currency: string; page: number };
    today: string;
    timezone: string;
    currencies: string[];
    totals: { received: number; refunded: number; payments: number; refunds: number };
    snapshot: string;
    hasNewCash: boolean;
    entries: Entry[];
    counts: Count[];
    pageCount: number;
}

const emptyEntries: Entry[] = [];

function moneyFor(currency: string) {
    const format = new Intl.NumberFormat(undefined, { style: 'currency', currency, currencyDisplay: 'code' });
    return (minor: number) => format.format(minor / 100);
}

function amountOf(raw: string) {
    if (!/^[0-9]{1,7}(\.[0-9]{1,2})?$/.test(raw)) return null;
    const [whole, fraction = ''] = raw.split('.');
    return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

export default function CashReconciliation({
    filter,
    today,
    timezone,
    currencies,
    totals,
    snapshot,
    hasNewCash,
    entries,
    counts,
    pageCount,
}: Props) {
    const { day, currency, page } = filter;
    const money = moneyFor(currency);
    const latest = counts?.[0];
    const movement = totals.received - totals.refunded;
    const ledgerPage = (target: number) =>
        `${endpoint}?${new URLSearchParams({ day, currency, page: String(target) })}`;
    return (
        <ClinicShell active="cash">
            <Head title="Cash reconciliation" />
            <header className="clinic-heading">
                <p className="clinic-eyebrow">Administration</p>
                <h1>Cash reconciliation</h1>
                <p>Compare cash recorded in the clinic with the money counted in the drawer.</p>
            </header>
            <div className="grid gap-4">
                <search className="clinic-card" aria-label="Select cash ledger">
                    <Form
                        key={`${day}:${currency}`}
                        action={endpoint}
                        method="get"
                        className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
                    >
                        <label className="clinic-field">
                            Clinic day <input type="date" name="day" defaultValue={day} max={today} required />
                        </label>
                        <div className="clinic-field">
                            <label htmlFor="cash-currency">Currency</label>
                            <select id="cash-currency" name="currency" defaultValue={currency}>
                                {currencies.map((option) => (
                                    <option key={option}>{option}</option>
                                ))}
                            </select>
                        </div>
                        <button type="submit" className="clinic-button clinic-secondary">
                            Show ledger
                        </button>
                    </Form>
                    <p className="mt-3 text-sm text-clinic-muted">
                        Times use {timezone}. Each currency is counted separately.
                    </p>
                </search>
                <dl className="grid gap-3 sm:grid-cols-3" aria-label="Cash totals">
                    <CashMetric
                        label="Cash received"
                        value={money(totals.received)}
                        detail={`${totals.payments} payment(s)`}
                    />
                    <CashMetric
                        label="Cash refunded"
                        value={money(totals.refunded)}
                        detail={`${totals.refunds} refund(s)`}
                    />
                    <CashMetric label="Net cash movement" value={money(movement)} detail="Receipts minus refunds" />
                </dl>
                <section className="clinic-card clinic-stack" aria-labelledby="cash-count-title">
                    <h2 id="cash-count-title">{latest ? 'Record a recount' : 'Record drawer count'}</h2>
                    <p className="text-sm text-clinic-muted">
                        Expected cash is opening float plus receipts minus refunds. Invoice corrections and voids do not
                        move cash.
                    </p>
                    {hasNewCash && (
                        <p className="clinic-error" role="status">
                            Cash changed after the last count. Review the ledger and record a recount.
                        </p>
                    )}
                    <CountForm
                        key={`${day}:${currency}:${latest?.id ?? 'none'}`}
                        {...{ day, currency, snapshot, latest, movement }}
                    />
                </section>
                <section className="clinic-card p-0" aria-labelledby="cash-ledger-title">
                    <header className="grid gap-1 p-4">
                        <h2 id="cash-ledger-title">Cash movements</h2>
                        <p className="text-sm text-clinic-muted">
                            Payments and refunds only, including cash history on invoices that are now voided.
                        </p>
                    </header>
                    <CashLedger entries={entries ?? emptyEntries} currency={currency} />
                    {pageCount > 1 && (
                        <nav
                            className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
                            aria-label="Cash movement pages"
                        >
                            {page > 1 && (
                                <Link className="clinic-link" href={ledgerPage(page - 1)} preserveScroll>
                                    Previous page
                                </Link>
                            )}
                            <span>
                                Page {page} of {pageCount}
                            </span>
                            {page < pageCount && (
                                <Link className="clinic-link" href={ledgerPage(page + 1)} preserveScroll>
                                    Next page
                                </Link>
                            )}
                        </nav>
                    )}
                </section>
                {latest && (
                    <section className="clinic-card clinic-stack" aria-labelledby="cash-history-title">
                        <h2 id="cash-history-title">Recent counts</h2>
                        <ol className="divide-y divide-clinic-line">
                            {counts.map((count) => {
                                const expected = count.openingMinor + count.receivedMinor - count.refundedMinor;
                                return (
                                    <li key={count.id} className="grid gap-1 py-3 text-sm">
                                        <p className="font-medium">
                                            {count.localTime} · {count.actor}
                                        </p>
                                        <p>
                                            Opening {money(count.openingMinor)} · Expected {money(expected)} · Counted{' '}
                                            {money(count.countedMinor)}
                                        </p>
                                        <p className="text-clinic-muted">
                                            {count.countedMinor === expected
                                                ? 'Balanced'
                                                : `Difference ${money(count.countedMinor - expected)}`}
                                            {count.note ? ` · ${count.note}` : ''}
                                        </p>
                                    </li>
                                );
                            })}
                        </ol>
                    </section>
                )}
            </div>
        </ClinicShell>
    );
}

function CashMetric({ label, value, detail }: { label: string; value: string; detail: string }) {
    return (
        <div className="clinic-card grid gap-1">
            <dt className="text-sm text-clinic-muted">{label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
            <dd className="text-sm text-clinic-muted">{detail}</dd>
        </div>
    );
}

function CountForm({
    day,
    currency,
    snapshot,
    latest,
    movement,
}: {
    day: string;
    currency: string;
    snapshot: string;
    latest?: Count;
    movement: number;
}) {
    const [opening, setOpening] = useState(latest ? (latest.openingMinor / 100).toFixed(2) : '0');
    const [counted, setCounted] = useState('');
    const openingMinor = amountOf(opening);
    const countedMinor = amountOf(counted);
    const expected = openingMinor === null ? null : openingMinor + movement;
    const difference = expected === null || countedMinor === null ? null : countedMinor - expected;
    const money = moneyFor(currency);
    return (
        <Form
            id="cash-count-form"
            aria-labelledby="cash-count-title"
            action={endpoint}
            method="post"
            className="clinic-stack"
            onError={() => focusFormError('cash-count-form')}
        >
            {({ errors, processing }) => (
                <>
                    <input type="hidden" name="day" value={day} />
                    <input type="hidden" name="currency" value={currency} />
                    <input type="hidden" name="snapshot" value={snapshot} />
                    <div className="grid gap-3 sm:grid-cols-2">
                        <label className="clinic-field">
                            Opening float ({currency})
                            <input
                                name="opening"
                                inputMode="decimal"
                                pattern={cashPattern}
                                value={opening}
                                onChange={(event) => setOpening(event.target.value)}
                                required
                                aria-invalid={Boolean(errors.opening)}
                                aria-describedby={errors.opening ? 'cash-error' : undefined}
                            />
                        </label>
                        <label className="clinic-field">
                            Counted cash ({currency})
                            <input
                                name="counted"
                                inputMode="decimal"
                                pattern={cashPattern}
                                value={counted}
                                onChange={(event) => setCounted(event.target.value)}
                                required
                                aria-invalid={Boolean(errors.counted)}
                                aria-describedby={errors.counted ? 'cash-error' : undefined}
                            />
                        </label>
                    </div>
                    <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm" aria-live="polite">
                        {expected !== null && (
                            <span>
                                Expected drawer cash: <strong>{money(expected)}</strong>
                            </span>
                        )}
                        {difference !== null && (
                            <span>
                                Difference: <strong>{money(difference)}</strong>
                            </span>
                        )}
                    </div>
                    <label className="clinic-field">
                        Count note{' '}
                        <span className="text-sm text-clinic-muted">
                            Required when the drawer differs from expected cash.
                        </span>
                        <textarea
                            name="note"
                            maxLength={500}
                            rows={2}
                            aria-invalid={Boolean(errors.note)}
                            aria-describedby={errors.note ? 'cash-error' : undefined}
                        />
                    </label>
                    {Object.keys(errors).length > 0 && (
                        <p id="cash-error" className="clinic-error" role="alert" data-form-error tabIndex={-1}>
                            {Object.values(errors)[0]}
                        </p>
                    )}
                    <div>
                        <button type="submit" className="clinic-button" disabled={processing}>
                            {latest ? 'Save recount' : 'Save cash count'}
                        </button>
                    </div>
                </>
            )}
        </Form>
    );
}

function CashLedger({ entries, currency }: { entries: Entry[]; currency: string }) {
    const columns = useMemo<ClinicColumn<Entry>[]>(() => {
        const money = moneyFor(currency);
        return [
            { accessorKey: 'localTime', header: 'Time' },
            {
                accessorKey: 'kind',
                header: 'Movement',
                cell: ({ row }) => (row.original.kind === 'payment' ? 'Payment' : 'Refund'),
            },
            {
                accessorKey: 'invoiceId',
                header: 'Invoice',
                cell: ({ row: { original } }) => (
                    <Link
                        className="clinic-link"
                        href={`/visits/${original.visitId}/dispensing-billing?section=invoice${original.voided ? `&invoice=${original.invoiceId}` : ''}`}
                    >
                        Invoice #{original.invoiceNumber}
                    </Link>
                ),
            },
            { accessorKey: 'actor', header: 'Recorded by' },
            {
                accessorKey: 'amountMinor',
                header: 'Cash amount',
                meta: { align: 'end' },
                cell: ({ row }) =>
                    money(row.original.kind === 'refund' ? -row.original.amountMinor : row.original.amountMinor),
            },
        ];
    }, [currency]);
    const table = useTable({
        features: clinicTableFeatures,
        data: entries,
        columns,
        getRowId: (entry) => `${entry.kind}:${entry.id}`,
        enableSorting: false,
    });
    return (
        <DataTable
            table={table}
            labelledBy="cash-ledger-title"
            emptyMessage="No cash movements for this day and currency."
            paginate={false}
        />
    );
}
