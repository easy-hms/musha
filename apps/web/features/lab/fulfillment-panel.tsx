import { Form } from '@inertiajs/react';
import { focusFormError } from '../../ui/clinic-shell';
import { useClinicTime } from '../../ui/clinic-time';

const statuses: Record<string, string> = {
    queued: 'Awaiting manual send',
    sent: 'Sent to lab',
    received: 'Awaiting quality check',
    remake: 'Remake required',
    ready: 'Ready for pickup or dispatch',
    notified: 'Ready · patient notified',
    in_transit: 'Out for delivery',
    cancelled: 'Lab cancelled',
};

const actionLabels: Record<string, string> = {
    send: 'Sent to lab',
    receive: 'Received from lab',
    pass_qc: 'Quality check passed',
    fail_qc: 'Quality check failed',
    send_remake: 'Remake sent',
    notify: 'Patient notified',
    dispatch: 'Delivery dispatched',
    cancel_lab: 'Lab cancellation and frame return confirmed',
};

export function labStatus(status: string, handedOverAt: string | null) {
    return handedOverAt ? 'Handed over' : statuses[status];
}

export interface FulfillmentAction {
    action: string;
    label: string;
    requiresNote: boolean;
}

export interface FulfillmentEvent {
    id: string;
    action: string;
    note: string;
    recorder: string;
    recordedAt: string;
}

export function FulfillmentPanel({
    endpoint,
    orderId,
    revision,
    actions,
    events,
}: {
    endpoint: string;
    orderId: string;
    revision: number;
    actions: FulfillmentAction[];
    events: FulfillmentEvent[];
}) {
    const clinicTime = useClinicTime();
    return (
        <>
            {actions.length > 0 && (
                <Form
                    key={revision}
                    id="lab-fulfillment"
                    className="clinic-stack"
                    action={endpoint}
                    method="post"
                    onError={() => focusFormError('lab-fulfillment')}
                >
                    {({ errors, processing }) => (
                        <>
                            <input type="hidden" name="revision" value={revision} />
                            <input type="hidden" name="orderId" value={orderId} />
                            <div className="clinic-field">
                                <label htmlFor="lab-action">Lab action</label>
                                <select
                                    id="lab-action"
                                    name="action"
                                    required
                                    defaultValue=""
                                    aria-invalid={Boolean(errors.action)}
                                >
                                    <option value="" disabled>
                                        Choose an action
                                    </option>
                                    {actions.map(({ action, label }) => (
                                        <option key={action} value={action}>
                                            {label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="clinic-field">
                                <label htmlFor="lab-note">Lab note</label>
                                <textarea
                                    id="lab-note"
                                    name="note"
                                    maxLength={500}
                                    aria-invalid={Boolean(errors.note)}
                                />
                                <p className="clinic-muted">
                                    Required for failed QC or cancellation. For delivery, include a tracking reference
                                    if available.
                                </p>
                            </div>
                            {(errors.action || errors.note || errors.revision) && (
                                <p className="clinic-error" tabIndex={-1} data-form-error>
                                    {errors.action || errors.note || errors.revision}
                                </p>
                            )}
                            <div className="clinic-actions">
                                <button type="submit" className="clinic-button" disabled={processing}>
                                    Save lab progress
                                </button>
                            </div>
                            {actions.some(({ action }) => action === 'cancel_lab') && (
                                <p className="clinic-muted">
                                    Confirm cancellation only when the external job is stopped and the frame is
                                    physically available at the clinic. This does not refund cash or release the
                                    reservation.
                                </p>
                            )}
                        </>
                    )}
                </Form>
            )}
            {events.length > 0 && (
                <details>
                    <summary>Lab activity ({events.length})</summary>
                    <ol className="clinic-stack">
                        {events.map((event) => (
                            <li key={event.id}>
                                <strong>{actionLabels[event.action]}</strong> · {event.recorder} ·{' '}
                                <time dateTime={event.recordedAt}>{clinicTime.dateTime(event.recordedAt)}</time>
                                {event.note && <p>{event.note}</p>}
                            </li>
                        ))}
                    </ol>
                </details>
            )}
        </>
    );
}
