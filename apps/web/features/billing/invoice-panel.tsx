import { Form, Link } from '@inertiajs/react';
import { useId, useState } from 'react';
import { Empty } from '../../ui/empty';
import { useClinicTime } from '../../ui/clinic-time';
import './invoice.css';

interface Invoice {
    id: string;
    number: number;
    currency: string;
    totalMinor: number;
    paidMinor: number;
    voidedAt: string | null;
    replacesId: string | null;
    replacesNumber: number | null;
}
interface Payment {
    id: string;
    amountMinor: number;
    recordedBy: string;
    createdAt: string;
}
export interface InvoicePanelProps {
    visitId: string;
    invoice: Invoice | null;
    lines: { id: string; description: string; amountMinor: number }[] | null;
    payments: Payment[] | null;
    currencies: string[];
    submissionKey: string;
    events: (Payment & { kind: string; reason: string })[] | null;
    eventKey: string;
    labSubmitted: boolean;
    canCorrectInvoice: boolean;
    activeOrder: boolean;
    invoiceHistory: Invoice[] | null;
    replacementInvoice: Invoice | null;
    viewingInvoiceHistory: boolean;
}

const eventNames: Record<string, string> = {
    debit: 'Additional charge',
    credit: 'Credit correction',
    refund: 'Cash refund',
    void: 'Invoice voided',
    dispensing_credit: 'Dispensing cancellation credit',
};

export function InvoicePanel({
    visitId,
    invoice,
    lines,
    payments,
    currencies,
    submissionKey,
    events,
    eventKey,
    labSubmitted,
    canCorrectInvoice,
    activeOrder,
    invoiceHistory,
    replacementInvoice,
    viewingInvoiceHistory,
}: InvoicePanelProps) {
    const clinicTime = useClinicTime();
    const path = `/visits/${visitId}/invoice`;
    const workspace = `/visits/${visitId}/dispensing-billing?section=invoice`;
    const balance = invoice && !invoice.voidedAt ? invoice.totalMinor - invoice.paidMinor : 0;
    const money = invoice
        ? new Intl.NumberFormat(undefined, { style: 'currency', currency: invoice.currency, currencyDisplay: 'code' })
        : null;
    return (
        <>
            {viewingInvoiceHistory && <Link href={workspace}>Back to current invoice</Link>}
            {Boolean(invoiceHistory?.length) && (
                <details className="clinic-card" open={viewingInvoiceHistory || undefined}>
                    <summary>Voided invoices ({invoiceHistory?.length})</summary>
                    <ul className="clinic-stack">
                        {invoiceHistory?.map((entry) => (
                            <li key={entry.id}>
                                <Link href={`${workspace}&invoice=${entry.id}`}>
                                    View voided invoice #{entry.number}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
            {invoice && money ? (
                <div className="clinic-workspace">
                    <section className="clinic-card invoice-summary" aria-labelledby="invoice-title">
                        <h3 id="invoice-title">Invoice #{invoice.number}</h3>
                        {invoice.replacesNumber && (
                            <p className="clinic-muted">Replaces invoice #{invoice.replacesNumber}</p>
                        )}
                        <dl className="invoice-hero">
                            <div>
                                <dt>Outstanding balance</dt>
                                <dd>{money.format(balance / 100)}</dd>
                            </div>
                        </dl>
                        <span className="invoice-state" data-paid={balance === 0 && !invoice.voidedAt}>
                            <span aria-hidden="true" />
                            {invoice.voidedAt ? 'Voided' : balance === 0 ? 'Paid in full' : 'Balance due'}
                        </span>
                        <div className="invoice-breakdown">
                            <h4>Invoice breakdown</h4>
                            <dl>
                                {lines?.map((line) => (
                                    <div key={line.id}>
                                        <dt>{line.description}</dt>
                                        <dd>{money.format(line.amountMinor / 100)}</dd>
                                    </div>
                                ))}
                                {events
                                    ?.filter(({ kind }) => ['debit', 'credit', 'dispensing_credit'].includes(kind))
                                    .reverse()
                                    .map((event) => (
                                        <div key={event.id}>
                                            <dt>{eventNames[event.kind]}</dt>
                                            <dd>
                                                {money.format(
                                                    ((event.kind === 'debit' ? 1 : -1) * event.amountMinor) / 100,
                                                )}
                                            </dd>
                                        </div>
                                    ))}
                                <div className="invoice-total">
                                    <dt>{invoice.voidedAt ? 'Total before void' : 'Invoice total'}</dt>
                                    <dd>{money.format(invoice.totalMinor / 100)}</dd>
                                </div>
                                <div>
                                    <dt>Net cash received</dt>
                                    <dd>{money.format(invoice.paidMinor / 100)}</dd>
                                </div>
                            </dl>
                        </div>
                        {balance === 0 && <p className="clinic-muted">No further payment is due on this invoice.</p>}
                    </section>
                    <div className="clinic-stack">
                        {balance > 0 && (
                            <section
                                className="clinic-card clinic-stack invoice-payment"
                                aria-labelledby="payment-title"
                            >
                                <div>
                                    <h3 id="payment-title">Record payment</h3>
                                    <p className="clinic-muted">Enter the amount actually received in cash.</p>
                                </div>
                                <Form
                                    className="clinic-stack"
                                    method="post"
                                    action={`${path}/payments`}
                                    errorBag="invoicePayment"
                                    options={{ preserveScroll: true }}
                                    resetOnSuccess={['amount']}
                                >
                                    {({ errors, processing }) => (
                                        <>
                                            <input type="hidden" name="submissionKey" value={submissionKey} />
                                            <input type="hidden" name="invoiceId" value={invoice.id} />
                                            <MoneyField
                                                label={`Cash received (${invoice.currency})`}
                                                error={errors.amount || errors.submissionKey}
                                            />
                                            <div className="clinic-actions">
                                                <button type="submit" className="clinic-button" disabled={processing}>
                                                    Record cash payment
                                                </button>
                                            </div>
                                        </>
                                    )}
                                </Form>
                            </section>
                        )}
                        {canCorrectInvoice && !invoice.voidedAt && !labSubmitted && (
                            <InvoiceCorrection
                                path={path}
                                submissionKey={eventKey}
                                invoice={invoice}
                                activeOrder={activeOrder}
                            />
                        )}
                        {labSubmitted && (
                            <p className="clinic-muted">Invoice changes are locked while the order is with the lab.</p>
                        )}
                        <section className="clinic-card invoice-history">
                            <h3>Payment history</h3>
                            {payments?.length ? (
                                <ul className="clinic-list">
                                    {payments.map((payment) => (
                                        <li key={payment.id}>
                                            <div>
                                                <strong>{money.format(payment.amountMinor / 100)}</strong>
                                                <p className="clinic-muted">Cash · {payment.recordedBy}</p>
                                            </div>
                                            <time className="clinic-muted" dateTime={payment.createdAt}>
                                                {clinicTime.dateTime(payment.createdAt)}
                                            </time>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <Empty title="No payments recorded" />
                            )}
                        </section>
                        {!!events?.length && (
                            <section className="clinic-card invoice-history">
                                <h3>Invoice changes</h3>
                                <ul className="clinic-list">
                                    {events.map((event) => (
                                        <li key={event.id}>
                                            <div>
                                                <strong>
                                                    {eventNames[event.kind]}
                                                    {event.amountMinor > 0 &&
                                                        ` · ${money.format(event.amountMinor / 100)}`}
                                                </strong>
                                                <p>{event.reason}</p>
                                                <p className="clinic-muted">
                                                    {event.recordedBy} ·{' '}
                                                    <time dateTime={event.createdAt}>
                                                        {clinicTime.dateTime(event.createdAt)}
                                                    </time>
                                                </p>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                    </div>
                </div>
            ) : null}
            {(!invoice || replacementInvoice) && (
                <section className="clinic-card clinic-stack">
                    <h3>
                        {replacementInvoice
                            ? `Replace voided invoice #${replacementInvoice.number}`
                            : 'Create consultation invoice'}
                    </h3>
                    <p className="clinic-muted">
                        Confirm the fee and currency before creating the invoice. Record cash received separately after
                        creating it.
                    </p>
                    <Form
                        className="clinic-stack"
                        method="post"
                        action={path}
                        errorBag="invoiceCreate"
                        options={{ preserveScroll: true }}
                    >
                        {({ errors, processing }) => (
                            <>
                                {replacementInvoice && (
                                    <input type="hidden" name="replacesId" value={replacementInvoice.id} />
                                )}
                                <div className="clinic-field">
                                    <label htmlFor="invoice-currency">Currency</label>
                                    <select
                                        id="invoice-currency"
                                        name="currency"
                                        defaultValue=""
                                        required
                                        aria-invalid={Boolean(errors.currency)}
                                        aria-describedby={errors.currency ? 'invoice-currency-error' : undefined}
                                    >
                                        <option value="" disabled>
                                            Choose currency
                                        </option>
                                        {currencies.map((code) => (
                                            <option value={code} key={code}>
                                                {code}
                                            </option>
                                        ))}
                                    </select>
                                    {errors.currency && (
                                        <p id="invoice-currency-error" className="clinic-error">
                                            {errors.currency}
                                        </p>
                                    )}
                                </div>
                                <MoneyField label="Consultation fee" error={errors.amount} />
                                <div className="clinic-actions">
                                    <button type="submit" className="clinic-button" disabled={processing}>
                                        {replacementInvoice ? 'Create replacement invoice' : 'Create invoice'}
                                    </button>
                                </div>
                            </>
                        )}
                    </Form>
                </section>
            )}
        </>
    );
}

function InvoiceCorrection({
    path,
    submissionKey,
    invoice,
    activeOrder,
}: {
    path: string;
    submissionKey: string;
    invoice: Invoice;
    activeOrder: boolean;
}) {
    const [kind, setKind] = useState('credit');
    return (
        <section className="clinic-card clinic-stack" aria-labelledby="invoice-correction-title">
            <h3 id="invoice-correction-title">Correct invoice or record refund</h3>
            <p className="clinic-muted">
                Changes preserve the original invoice and receipts. Refund cash before reducing the total below cash
                held.
            </p>
            <Form
                className="clinic-stack"
                method="post"
                action={`${path}/events`}
                errorBag="invoiceEvent"
                options={{ preserveScroll: true }}
                aria-labelledby="invoice-correction-title"
                resetOnSuccess={['amount', 'reason']}
                onBefore={() =>
                    kind !== 'void' || window.confirm('Void this invoice? No further payments can be recorded.')
                }
            >
                {({ errors, processing }) => (
                    <>
                        <input type="hidden" name="submissionKey" value={submissionKey} />
                        <input type="hidden" name="invoiceId" value={invoice.id} />
                        <label className="clinic-field">
                            Change type
                            <select name="kind" value={kind} onChange={(event) => setKind(event.target.value)}>
                                <option value="credit">Reduce invoice total</option>
                                <option value="debit">Increase invoice total</option>
                                <option value="refund" disabled={invoice.paidMinor === 0}>
                                    Record cash refunded
                                </option>
                                <option value="void" disabled={invoice.paidMinor !== 0 || activeOrder}>
                                    Void invoice
                                </option>
                            </select>
                        </label>
                        {kind !== 'void' && <MoneyField label={`Amount (${invoice.currency})`} error={errors.amount} />}
                        <label className="clinic-field">
                            Reason (required)
                            <textarea name="reason" required maxLength={500} aria-invalid={Boolean(errors.reason)} />
                        </label>
                        {(errors.reason || errors.invoiceEvent || errors.submissionKey) && (
                            <p className="clinic-error" role="alert">
                                {errors.reason || errors.invoiceEvent || errors.submissionKey}
                            </p>
                        )}
                        <button type="submit" className="clinic-button clinic-secondary" disabled={processing}>
                            {kind === 'void' ? 'Void invoice' : kind === 'refund' ? 'Record refund' : 'Save correction'}
                        </button>
                    </>
                )}
            </Form>
        </section>
    );
}

function MoneyField({ label, error }: { label: string; error?: string }) {
    const id = useId();
    return (
        <div className="clinic-field">
            <label htmlFor={id}>{label}</label>
            <input
                id={id}
                name="amount"
                inputMode="decimal"
                maxLength={10}
                placeholder="0.00"
                required
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${id}-error` : undefined}
            />
            {error && (
                <p className="clinic-error" id={`${id}-error`}>
                    {error}
                </p>
            )}
        </div>
    );
}
