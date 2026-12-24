import { Form, Head, Link } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { ClinicShell } from '../../ui/clinic-shell';
import { Empty } from '../../ui/empty';
import { InvoicePanel, type InvoicePanelProps } from '../billing/invoice-panel';
import { VisitWorkspaceHeader } from '../visits/workspace-header';
import { FittingFields, FittingSummary, type Fitting } from './fitting';
import './workspace.css';

interface Optics {
    eye: string;
    sphereHundredths: number | null;
    cylinderHundredths: number | null;
    axis: number | null;
    addHundredths: number | null;
}

interface CatalogItem {
    id: string;
    code: string;
    name: string;
    priceMinor: number;
}
type Frame = CatalogItem & { available: number };
type Lens = CatalogItem & { tintMinor: number };
interface Order {
    id: string;
    number: number;
    frameId: string;
    lensId: string;
    currency: string;
    frameLabel: string;
    lensLabel: string;
    frameMinor: number;
    lensMinor: number;
    lensTintMinor: number;
    version: number;
    confirmedAt: string | null;
    cancelledAt: string | null;
    replacesId: string | null;
}

interface Props extends InvoicePanelProps {
    visitNumber: number;
    patientId: string;
    patientNumber: number;
    patientName: string;
    canConsult: boolean;
    prescriptionAvailable: boolean;
    account: { id: string; currency: string; totalMinor: number; paidMinor: number; voidedAt: string | null } | null;
    prescription: { id: string; number: number; eyes: Optics[] | null } | null;
    order: Order | null;
    orderHistory?: Order[];
    orderLabSubmitted?: boolean;
    frames: Frame[];
    lenses: Lens[];
    openInvoice: boolean;
    fitting: Fitting | null;
    progress: string;
}

export default function DispensingPage({
    visitId,
    visitNumber,
    patientId,
    patientNumber,
    patientName,
    canConsult,
    prescriptionAvailable,
    account,
    prescription,
    order,
    orderHistory = [],
    orderLabSubmitted = false,
    frames,
    lenses,
    labSubmitted,
    openInvoice,
    fitting,
    progress,
    ...invoiceProps
}: Props) {
    const root = `/visits/${visitId}`;
    const [editing, setEditing] = useState(false);
    const invoiceSection = useRef<HTMLElement>(null);
    useEffect(() => {
        if (!openInvoice) return;
        invoiceSection.current?.focus({ preventScroll: true });
        invoiceSection.current?.scrollIntoView({ block: 'start' });
    }, [openInvoice, visitId]);
    const ready = Boolean(account && !account.voidedAt && prescription);
    const status =
        progress === 'complete'
            ? 'Handed over'
            : !order && orderHistory.length > 0
              ? 'Cancelled · frame released'
              : order?.confirmedAt
                ? 'Confirmed · frame reserved'
                : order
                  ? 'Draft quote'
                  : ready
                    ? 'Ready to quote'
                    : 'Not ready';
    return (
        <ClinicShell active="visits">
            <Head title="Dispensing & billing" />
            <VisitWorkspaceHeader
                visitId={visitId}
                visitNumber={visitNumber}
                patientId={patientId}
                patientNumber={patientNumber}
                patientName={patientName}
                title="Dispensing & billing"
                current="dispensing-billing"
                status={status}
                progress={progress}
                canConsult={canConsult}
                prescriptionAvailable={prescriptionAvailable}
            />
            <nav className="dispensing-sections-nav" aria-label="On this page">
                <a href="#visit-order">Order &amp; stock</a>
                <a href="#visit-invoice">Invoice &amp; payments</a>
            </nav>
            <div className="clinic-stack">
                <section
                    id="visit-order"
                    className="clinic-stack dispensing-workspace-section"
                    aria-labelledby="visit-order-title"
                    tabIndex={-1}
                >
                    <h2 id="visit-order-title">Order &amp; stock</h2>
                    <div className={prescription ? 'clinic-workspace' : undefined}>
                        <section className="clinic-card clinic-stack">
                            {!account || !prescription ? (
                                <>
                                    <h3>Before starting a dispensing order</h3>
                                    <ul className="clinic-list">
                                        <li>
                                            <span>
                                                {prescription
                                                    ? 'Prescription issued'
                                                    : 'An issued prescription is required.'}
                                            </span>
                                            {canConsult && !prescription && (
                                                <Link
                                                    className="clinic-button clinic-secondary"
                                                    href={prescriptionAvailable ? `${root}/prescription` : root}
                                                >
                                                    {prescriptionAvailable ? 'Open prescription' : 'Open exam'}
                                                </Link>
                                            )}
                                        </li>
                                        <li>
                                            <span>
                                                {account
                                                    ? 'Consultation invoice created'
                                                    : 'A consultation invoice is required.'}
                                            </span>
                                            {!account && (
                                                <a className="clinic-button clinic-secondary" href="#visit-invoice">
                                                    Go to invoice
                                                </a>
                                            )}
                                        </li>
                                    </ul>
                                </>
                            ) : account.voidedAt ? (
                                <p className="clinic-muted">
                                    Create a replacement invoice before starting a new quote.
                                </p>
                            ) : !order || (editing && !order.confirmedAt) ? (
                                <DraftForm
                                    path={`${root}/dispensing`}
                                    order={order}
                                    fitting={fitting}
                                    frames={frames}
                                    lenses={lenses}
                                    currency={account.currency}
                                    invoiceId={account.id}
                                    replaces={order ? undefined : orderHistory[0]}
                                    onClose={order ? () => setEditing(false) : undefined}
                                    onSaved={() => setEditing(false)}
                                />
                            ) : (
                                <Quote
                                    path={`${root}/dispensing`}
                                    labPath={`${root}/lab`}
                                    order={order}
                                    fitting={fitting}
                                    frames={frames}
                                    labSubmitted={orderLabSubmitted}
                                    handedOver={progress === 'complete'}
                                    replacesNumber={orderHistory.find(({ id }) => id === order.replacesId)?.number}
                                    onEdit={() => setEditing(true)}
                                />
                            )}
                            {orderHistory.map((entry) => (
                                <section className="clinic-card clinic-stack" key={entry.id}>
                                    <h3>Cancelled order #{entry.number}</h3>
                                    <p>
                                        {entry.frameLabel} · {entry.lensLabel}
                                    </p>
                                    <p className="clinic-muted">
                                        {entry.confirmedAt
                                            ? 'The original charge was credited and reservation released.'
                                            : 'The draft was retired without charging or reserving stock.'}
                                    </p>
                                </section>
                            ))}
                        </section>
                        {prescription && (
                            <PrescriptionCard
                                prescription={prescription}
                                href={canConsult ? `${root}/prescription` : undefined}
                            />
                        )}
                    </div>
                </section>
                <section
                    ref={invoiceSection}
                    id="visit-invoice"
                    className="clinic-stack dispensing-workspace-section"
                    aria-labelledby="visit-invoice-title"
                    tabIndex={-1}
                >
                    <h2 id="visit-invoice-title">Invoice &amp; payments</h2>
                    <InvoicePanel {...invoiceProps} visitId={visitId} labSubmitted={labSubmitted} />
                </section>
            </div>
        </ClinicShell>
    );
}

function DraftForm({
    path,
    order,
    fitting,
    frames,
    lenses,
    currency,
    invoiceId,
    replaces,
    onClose,
    onSaved,
}: {
    path: string;
    order: Order | null;
    fitting: Fitting | null;
    frames: Frame[];
    lenses: Lens[];
    currency: string;
    invoiceId: string;
    replaces?: Order;
    onClose?: () => void;
    onSaved: () => void;
}) {
    const canQuote = frames.some((frame) => frame.available > 0) && lenses.length > 0;
    return (
        <>
            <h3>{replaces ? `Build replacement quote for order #${replaces.number}` : 'Build a quote'}</h3>
            <p className="clinic-muted">
                Choose one frame and one lens package. Saving a draft does not reserve stock or add a charge.
            </p>
            {!canQuote && (
                <Empty
                    title="Catalog items unavailable"
                    description={`An in-stock frame and a lens package in ${currency} that covers the prescription are required. Ask the clinic administrator to update the catalog.`}
                />
            )}
            <Form className="clinic-stack" action={path} method="post" errorBag="dispensingQuote" onSuccess={onSaved}>
                {({ errors, processing }) => (
                    <>
                        <input type="hidden" name="version" value={order?.version ?? 0} />
                        {order && <input type="hidden" name="orderId" value={order.id} />}
                        <input type="hidden" name="invoiceId" value={invoiceId} />
                        {replaces && <input type="hidden" name="replacesId" value={replaces.id} />}
                        <div className="clinic-field">
                            <label htmlFor="dispensing-frame">Frame</label>
                            <select
                                id="dispensing-frame"
                                name="frameId"
                                defaultValue={order?.frameId ?? ''}
                                required
                                aria-invalid={Boolean(errors.frameId)}
                                aria-describedby={errors.frameId ? 'frame-error' : undefined}
                            >
                                <option value="" disabled>
                                    Choose a stocked frame
                                </option>
                                {frames.map((frame) => (
                                    <option key={frame.id} value={frame.id} disabled={frame.available === 0}>
                                        {frame.code} · {frame.name} · {money(frame.priceMinor, currency)} ·{' '}
                                        {frame.available} available
                                    </option>
                                ))}
                            </select>
                            {errors.frameId && (
                                <p id="frame-error" className="clinic-error">
                                    {errors.frameId}
                                </p>
                            )}
                        </div>
                        <div className="clinic-field">
                            <label htmlFor="dispensing-lens">Lens package</label>
                            <select
                                id="dispensing-lens"
                                name="lensId"
                                defaultValue={order?.lensId ?? ''}
                                required
                                aria-invalid={Boolean(errors.lensId)}
                                aria-describedby={errors.lensId ? 'lens-error' : undefined}
                            >
                                <option value="" disabled>
                                    Choose a lens package
                                </option>
                                {lenses.map((lens) => (
                                    <option key={lens.id} value={lens.id}>
                                        {lens.code} · {lens.name} · {money(lens.priceMinor, currency)}
                                        {lens.tintMinor > 0 ? ` (+${money(lens.tintMinor, currency)} with tint)` : ''}
                                    </option>
                                ))}
                            </select>
                            {errors.lensId && (
                                <p id="lens-error" className="clinic-error">
                                    {errors.lensId}
                                </p>
                            )}
                        </div>
                        <FittingFields fitting={fitting} errors={errors} />
                        {errors.version && (
                            <p className="clinic-error" role="alert">
                                {errors.version}{' '}
                                <Link href={path} className="underline">
                                    Reload order
                                </Link>
                            </p>
                        )}
                        <div className="clinic-actions">
                            <button
                                className="clinic-button"
                                type="submit"
                                disabled={!canQuote || processing || Boolean(errors.version)}
                            >
                                Save draft quote
                            </button>
                            {onClose && (
                                <button className="clinic-button clinic-secondary" type="button" onClick={onClose}>
                                    Back to quote
                                </button>
                            )}
                        </div>
                    </>
                )}
            </Form>
        </>
    );
}

function Quote({
    path,
    labPath,
    order,
    fitting,
    frames,
    labSubmitted,
    handedOver,
    replacesNumber,
    onEdit,
}: {
    path: string;
    labPath: string;
    order: Order;
    replacesNumber?: number;
    fitting: Fitting | null;
    frames: Frame[];
    labSubmitted: boolean;
    handedOver: boolean;
    onEdit: () => void;
}) {
    const unavailable =
        !order.confirmedAt && !frames.some((frame) => frame.id === order.frameId && frame.available > 0);
    return (
        <>
            <h3>
                {order.cancelledAt
                    ? `Cancelled order #${order.number}`
                    : order.confirmedAt
                      ? `Confirmed order #${order.number}`
                      : 'Review draft quote'}
            </h3>
            {replacesNumber && <p className="clinic-muted">Replaces dispensing order #{replacesNumber}</p>}
            <dl className="clinic-details">
                <div>
                    <dt>Frame</dt>
                    <dd>
                        {order.frameLabel} · {money(order.frameMinor, order.currency)}
                    </dd>
                </div>
                <div>
                    <dt>Lens package</dt>
                    <dd>
                        {order.lensLabel} · {money(order.lensMinor, order.currency)}
                        {order.lensTintMinor > 0 && (
                            <span className="block text-sm text-clinic-muted">
                                Includes {money(order.lensTintMinor, order.currency)} tint surcharge
                            </span>
                        )}
                    </dd>
                </div>
                <div>
                    <dt>Dispensing total</dt>
                    <dd>
                        <strong>{money(order.frameMinor + order.lensMinor, order.currency)}</strong>
                    </dd>
                </div>
            </dl>
            <FittingSummary fitting={fitting} />
            {order.cancelledAt ? (
                <p className="clinic-muted">
                    The reservation was released and the original dispensing charge was credited.
                </p>
            ) : order.confirmedAt ? (
                <>
                    <p className="clinic-muted">
                        {handedOver
                            ? 'The frame was deducted from stock at handover.'
                            : 'One frame is reserved and the charge is on the visit invoice.'}
                    </p>
                    <div className="clinic-actions">
                        <Link className="clinic-button clinic-secondary" href={labPath}>
                            Lab submission
                        </Link>
                    </div>
                    {!labSubmitted && (
                        <Form
                            className="clinic-stack"
                            action={`${path}/cancellation`}
                            errorBag="dispensingCancel"
                            method="post"
                            aria-label="Cancel dispensing order"
                            onBefore={() =>
                                window.confirm('Cancel this order, release the frame and credit the dispensing charge?')
                            }
                        >
                            {({ errors, processing }) => (
                                <>
                                    <input type="hidden" name="version" value={order.version} />
                                    <input type="hidden" name="orderId" value={order.id} />
                                    <label className="clinic-field">
                                        Cancellation reason (required)
                                        <textarea
                                            name="reason"
                                            required
                                            maxLength={500}
                                            aria-invalid={Boolean(errors.reason)}
                                        />
                                    </label>
                                    {(errors.cancellation || errors.reason) && (
                                        <p className="clinic-error" role="alert">
                                            {errors.cancellation || errors.reason}
                                        </p>
                                    )}
                                    <button
                                        className="clinic-button clinic-secondary"
                                        type="submit"
                                        disabled={processing}
                                    >
                                        Cancel dispensing order
                                    </button>
                                </>
                            )}
                        </Form>
                    )}
                </>
            ) : (
                <>
                    <p className="clinic-muted">
                        Confirming reserves one frame and adds this amount to the invoice. This does not record a
                        payment.
                    </p>
                    {unavailable && (
                        <p className="clinic-error">
                            This frame is no longer available. Edit the quote to choose another.
                        </p>
                    )}
                    <Form
                        className="clinic-stack"
                        action={`${path}/confirm`}
                        method="post"
                        errorBag="dispensingConfirm"
                    >
                        {({ errors, processing }) => (
                            <>
                                <input type="hidden" name="version" value={order.version} />
                                <input type="hidden" name="orderId" value={order.id} />
                                {(errors.confirm || errors.version) && (
                                    <p className="clinic-error" role="alert">
                                        {errors.confirm || errors.version}
                                    </p>
                                )}
                                <div className="clinic-actions">
                                    <button
                                        className="clinic-button clinic-secondary"
                                        type="button"
                                        onClick={onEdit}
                                        disabled={processing}
                                    >
                                        Edit quote
                                    </button>
                                    <button
                                        className="clinic-button"
                                        type="submit"
                                        disabled={unavailable || processing}
                                    >
                                        Confirm order
                                    </button>
                                </div>
                            </>
                        )}
                    </Form>
                </>
            )}
        </>
    );
}

function PrescriptionCard({ prescription, href }: { prescription: NonNullable<Props['prescription']>; href?: string }) {
    return (
        <section className="clinic-card clinic-stack">
            <h3>Issued prescription #{prescription.number}</h3>
            <p className="clinic-muted">Optical values are linked to the order and cannot be changed here.</p>
            <dl className="clinic-details">
                {['right', 'left'].map((eye) => {
                    const values = prescription.eyes?.find((saved) => saved.eye === eye);
                    return (
                        <div key={eye}>
                            <dt>{eye === 'right' ? 'Right eye (OD)' : 'Left eye (OS)'}</dt>
                            <dd>
                                {values
                                    ? `SPH ${power(values.sphereHundredths)} · CYL ${power(values.cylinderHundredths)} · Axis ${values.axis ?? '—'} · ADD ${power(values.addHundredths)}`
                                    : 'Not prescribed'}
                            </dd>
                        </div>
                    );
                })}
            </dl>
            {href && (
                <Link className="underline" href={href}>
                    View issued prescription
                </Link>
            )}
        </section>
    );
}

function money(amount: number, currency: string) {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, currencyDisplay: 'code' }).format(
        amount / 100,
    );
}

function power(value: number | null) {
    return value == null ? '—' : `${value > 0 ? '+' : ''}${(value / 100).toFixed(2)}`;
}
