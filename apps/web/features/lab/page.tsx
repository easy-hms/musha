import { Form, Head, Link } from '@inertiajs/react';
import { ClinicShell, focusFormError } from '../../ui/clinic-shell';
import { Empty } from '../../ui/empty';
import { FittingSummary, type Fitting } from '../dispensing/fitting';
import { VisitProgress } from '../visits/progress';
import { FulfillmentPanel, labStatus, type FulfillmentAction, type FulfillmentEvent } from './fulfillment-panel';
import { useClinicTime } from '../../ui/clinic-time';

interface Products {
    id: string;
    frame: string;
    lens: string;
    prescriptionId: string;
    prescriptionNumber: number;
}
interface Order extends Products {
    number: number;
    dispensingId: string;
    dispensingNumber: number;
    submittedAt: string;
    submittedBy: string;
    handedOverAt: string | null;
    handoverMethod: 'collected' | 'delivered' | null;
    fulfillmentStatus: string;
    fulfillmentRevision: number;
}
interface Candidate extends Products {
    confirmedAt: string | null;
    balanceMinor: number;
    currency: string;
}
interface Optics {
    eye: string;
    sphereHundredths: number | null;
    cylinderHundredths: number | null;
    axis: number | null;
    addHundredths: number | null;
}
interface Props {
    visitId: string;
    visitNumber: number;
    order: Order | null;
    candidate: Candidate | null;
    eyes: Optics[];
    canSubmit: boolean;
    canHandover: boolean;
    canConsult: boolean;
    progress: string;
    fitting: Fitting | null;
    fulfillmentActions?: FulfillmentAction[] | null;
    fulfillmentEvents?: FulfillmentEvent[];
    historicalOrder?: boolean;
}

export default function LabOrder({
    visitId,
    visitNumber,
    order,
    candidate,
    eyes,
    canSubmit,
    canHandover,
    canConsult,
    progress,
    fitting,
    fulfillmentActions,
    fulfillmentEvents = [],
    historicalOrder,
}: Props) {
    const clinicTime = useClinicTime();
    const visit = `/visits/${visitId}`;
    const products = order ?? candidate;
    const unconfirmed = !candidate?.confirmedAt;
    const unpaid = (candidate?.balanceMinor ?? 0) > 0;
    return (
        <ClinicShell active="lab">
            <Head title={order ? `Lab order #${order.number}` : 'Lab submission'} />
            <nav className="clinic-breadcrumb" aria-label="Breadcrumb">
                <Link href="/lab">Lab queue</Link>
                <span aria-hidden="true">/</span>
                <span aria-current="page">{order ? `Order #${order.number}` : `Visit #${visitNumber}`}</span>
            </nav>
            <header className="clinic-heading clinic-heading-action">
                <div>
                    <h1>{order ? `Lab order #${order.number}` : 'Lab submission'}</h1>
                    <p>
                        Visit #{visitNumber}
                        {order ? ` · Dispensing order #${order.dispensingNumber}` : ''}
                    </p>
                </div>
                <span className="clinic-badge">
                    {order
                        ? labStatus(order.fulfillmentStatus, order.handedOverAt)
                        : canSubmit
                          ? 'Ready to submit'
                          : 'Not ready'}
                </span>
            </header>
            <VisitProgress progress={progress} visitId={visitId} canConsult={canConsult} />
            <div className="clinic-workspace">
                <section className="clinic-card clinic-stack">
                    <h2>{order ? 'Submitted order details' : 'Review order details'}</h2>
                    {products ? (
                        <dl className="clinic-details">
                            <div>
                                <dt>Frame</dt>
                                <dd>{products.frame}</dd>
                            </div>
                            <div>
                                <dt>Lens package</dt>
                                <dd>{products.lens}</dd>
                            </div>
                            <div>
                                <dt>Issued prescription</dt>
                                <dd>#{products.prescriptionNumber}</dd>
                            </div>
                        </dl>
                    ) : (
                        <Empty title="No dispensing order" description="This visit has no dispensing order yet." />
                    )}
                    {eyes.length > 0 && (
                        <div className="clinic-workspace">
                            {(['right', 'left'] as const).map((eye) => {
                                const values = eyes.find((reading) => reading.eye === eye);
                                return (
                                    <section
                                        className="clinic-card"
                                        aria-label={eye === 'right' ? 'Right eye (OD)' : 'Left eye (OS)'}
                                        key={eye}
                                    >
                                        <h3>{eye === 'right' ? 'Right eye (OD)' : 'Left eye (OS)'}</h3>
                                        {values ? (
                                            <dl className="clinic-details">
                                                <div>
                                                    <dt>Sphere (D)</dt>
                                                    <dd>{power(values.sphereHundredths)}</dd>
                                                </div>
                                                <div>
                                                    <dt>Cylinder (D)</dt>
                                                    <dd>{power(values.cylinderHundredths)}</dd>
                                                </div>
                                                <div>
                                                    <dt>Axis (°)</dt>
                                                    <dd>{values.axis ?? '—'}</dd>
                                                </div>
                                                <div>
                                                    <dt>ADD (D)</dt>
                                                    <dd>{power(values.addHundredths)}</dd>
                                                </div>
                                            </dl>
                                        ) : (
                                            <p className="clinic-muted">Not prescribed</p>
                                        )}
                                    </section>
                                );
                            })}
                        </div>
                    )}
                    {products && <FittingSummary fitting={fitting} />}
                </section>
                <section className="clinic-card clinic-stack" aria-labelledby="lab-status">
                    <h2 id="lab-status">Lab fulfillment</h2>
                    {order ? (
                        <>
                            <p>
                                Added by {order.submittedBy} on{' '}
                                <time dateTime={order.submittedAt}>{clinicTime.dateTime(order.submittedAt)}</time>.
                            </p>
                            {historicalOrder && <Link href={`${visit}/lab`}>Back to current lab workspace</Link>}
                            {!historicalOrder && !order.handedOverAt && order.fulfillmentStatus !== 'cancelled' && (
                                <>
                                    <p className="clinic-muted">
                                        Send the order to the lab outside this app. This workspace only records what
                                        staff have done.
                                    </p>
                                    <div className="clinic-actions">
                                        <Link
                                            className="clinic-button clinic-secondary"
                                            href={`${visit}/lab/print?order=${order.id}`}
                                        >
                                            Open printable work order
                                        </Link>
                                    </div>
                                </>
                            )}
                            <FulfillmentPanel
                                endpoint={`${visit}/lab/fulfillment`}
                                orderId={order.id}
                                revision={order.fulfillmentRevision}
                                actions={fulfillmentActions ?? []}
                                events={fulfillmentEvents}
                            />
                            <h3>Patient handover</h3>
                            {order.handedOverAt ? (
                                <p>
                                    {order.handoverMethod === 'delivered' ? 'Delivered' : 'Collected'} on{' '}
                                    <time dateTime={order.handedOverAt}>{clinicTime.dateTime(order.handedOverAt)}</time>
                                    .
                                </p>
                            ) : canHandover ? (
                                <Form
                                    id="lab-handover"
                                    className="clinic-stack"
                                    action={`${visit}/lab/handover`}
                                    method="post"
                                    onError={() => focusFormError('lab-handover')}
                                >
                                    {({ errors, processing }) => (
                                        <>
                                            <input type="hidden" name="orderId" value={order.id} />
                                            <p className="clinic-muted">
                                                Record this only after the patient has received the eyewear. This
                                                deducts the reserved frame from stock.
                                            </p>
                                            <div className="clinic-field">
                                                <label htmlFor="handover-method">Handover method</label>
                                                <select
                                                    id="handover-method"
                                                    name="method"
                                                    required
                                                    defaultValue=""
                                                    aria-invalid={Boolean(errors.method)}
                                                    aria-describedby={errors.method ? 'handover-error' : undefined}
                                                >
                                                    <option value="" disabled>
                                                        Choose a method
                                                    </option>
                                                    {order.fulfillmentStatus === 'in_transit' ? (
                                                        <option value="delivered">Delivered</option>
                                                    ) : (
                                                        <option value="collected">Collected in clinic</option>
                                                    )}
                                                </select>
                                                {errors.method && (
                                                    <p
                                                        id="handover-error"
                                                        className="clinic-error"
                                                        tabIndex={-1}
                                                        data-form-error
                                                    >
                                                        {errors.method}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="clinic-actions">
                                                <button className="clinic-button" type="submit" disabled={processing}>
                                                    Record handover
                                                </button>
                                            </div>
                                        </>
                                    )}
                                </Form>
                            ) : (
                                <p className="clinic-muted">
                                    {order.fulfillmentStatus === 'cancelled'
                                        ? 'Handover is unavailable. Review the refund and dispensing cancellation in billing.'
                                        : 'Pass the quality check, complete the consultation and settle the invoice before recording handover.'}
                                </p>
                            )}
                        </>
                    ) : canSubmit ? (
                        <>
                            <p>The dispensing order is confirmed and the visit invoice is paid in full.</p>
                            <p className="clinic-muted">
                                Submitting saves a copy of these details in the clinic’s lab queue. No external transfer
                                is made.
                            </p>
                            <Form
                                id="lab-submit"
                                className="clinic-stack"
                                method="post"
                                action={`${visit}/lab`}
                                onError={() => focusFormError('lab-submit')}
                            >
                                {({ errors, processing }) => (
                                    <>
                                        <input type="hidden" name="dispensingId" value={candidate?.id} />
                                        {errors.submission && (
                                            <p className="clinic-error" tabIndex={-1} data-form-error>
                                                {errors.submission}
                                            </p>
                                        )}
                                        <div className="clinic-actions">
                                            <button type="submit" className="clinic-button" disabled={processing}>
                                                Submit to lab queue
                                            </button>
                                        </div>
                                    </>
                                )}
                            </Form>
                        </>
                    ) : (
                        <>
                            {unconfirmed && <p>Confirm the dispensing order first.</p>}
                            {unpaid && candidate && (
                                <p>
                                    Outstanding balance:{' '}
                                    <strong>
                                        {new Intl.NumberFormat(undefined, {
                                            style: 'currency',
                                            currency: candidate.currency,
                                            currencyDisplay: 'code',
                                        }).format(candidate.balanceMinor / 100)}
                                    </strong>
                                    . Pay the visit invoice in full before submitting.
                                </p>
                            )}
                            {!unconfirmed && !unpaid && (
                                <p>
                                    This order is not eligible. Check that it has an issued prescription and a
                                    dispensing charge on the invoice.
                                </p>
                            )}
                        </>
                    )}
                    <div className="clinic-actions">
                        <Link className="clinic-button clinic-secondary" href={`${visit}/dispensing-billing`}>
                            Open dispensing
                        </Link>
                        {unpaid && !order && (
                            <Link
                                className="clinic-button clinic-secondary"
                                href={`${visit}/dispensing-billing?section=invoice`}
                            >
                                Open invoice
                            </Link>
                        )}
                    </div>
                </section>
            </div>
        </ClinicShell>
    );
}

function power(amount: number | null) {
    return amount == null ? '—' : `${amount > 0 ? '+' : ''}${(amount / 100).toFixed(2)}`;
}
