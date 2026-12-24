import { Form, Head, Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { ClinicShell } from '../../../../ui/clinic-shell';
import { PatientBreadcrumb, type PatientIdentity } from '../dashboard';
import { useClinicTime } from '../../../../ui/clinic-time';

interface RecordEvent {
    id: string;
    patientId: string;
    targetId: string | null;
    patientNumber: number;
    targetNumber: number | null;
    kind: 'archive' | 'restore' | 'merge';
    reason: string;
    actor: string;
    createdAt: string;
}

export default function PatientMaintenance({
    patient,
    events,
    canMerge,
}: {
    patient: PatientIdentity;
    events: RecordEvent[] | null;
    canMerge: boolean;
}) {
    const clinicTime = useClinicTime();
    const path = `/patients/${patient.id}`;
    const restoring = Boolean(patient.archivedAt);
    const [targetNumber, setTargetNumber] = useState('');
    const [loading, setLoading] = useState(false);
    const mergeError = usePage().props.errors.merge;
    return (
        <ClinicShell active="patients">
            <Head title="Patient record maintenance" />
            <PatientBreadcrumb patient={patient} current="Record maintenance" />
            <header className="clinic-heading">
                <h1>Record maintenance</h1>
                <p>
                    {patient.firstName} {patient.lastName} · Patient #{patient.number}
                </p>
            </header>
            <div className="clinic-workspace">
                <section className="clinic-card clinic-stack" aria-labelledby="record-state-title">
                    <h2 id="record-state-title">Record status</h2>
                    {patient.mergedIntoId ? (
                        <p>
                            This duplicate cannot be restored.{' '}
                            <Link className="patient-text-link" href={`/patients/${patient.mergedIntoId}`}>
                                Open the retained record
                            </Link>
                            .
                        </p>
                    ) : (
                        <>
                            <p className="clinic-muted">
                                {restoring
                                    ? 'Archived records are read-only. Restore this record to allow new appointments and updates.'
                                    : 'Archiving removes the record from the active directory without deleting its history. Resolve any open visits or scheduled bookings first.'}
                            </p>
                            <Form
                                action={`${path}/record-state`}
                                method="post"
                                className="clinic-stack"
                                aria-labelledby="record-state-title"
                                resetOnSuccess={['reason']}
                                onBefore={() => restoring || window.confirm('Archive this patient record?')}
                            >
                                {({ errors, processing }) => (
                                    <>
                                        <input type="hidden" name="action" value={restoring ? 'restore' : 'archive'} />
                                        <label className="clinic-field">
                                            Reason (required)
                                            <textarea
                                                name="reason"
                                                maxLength={500}
                                                required
                                                aria-invalid={Boolean(errors.reason)}
                                            />
                                        </label>
                                        {(errors.recordState || errors.reason) && (
                                            <p className="clinic-error" role="alert">
                                                {errors.recordState || errors.reason}
                                            </p>
                                        )}
                                        <button type="submit" className="clinic-button" disabled={processing}>
                                            {restoring ? 'Restore record' : 'Archive record'}
                                        </button>
                                    </>
                                )}
                            </Form>
                        </>
                    )}
                </section>
                {canMerge && !restoring && (
                    <section className="clinic-card clinic-stack" aria-labelledby="merge-entry-title">
                        <h2 id="merge-entry-title">Merge a duplicate</h2>
                        <p className="clinic-muted">
                            This record is the duplicate. Enter the ID of the patient record you want to keep and review
                            both records before confirming.
                        </p>
                        <form
                            action={`${path}/merge`}
                            method="get"
                            className="clinic-stack"
                            aria-labelledby="merge-entry-title"
                            onSubmit={(event) => {
                                event.preventDefault();
                                router.get(
                                    `${path}/merge`,
                                    { number: targetNumber },
                                    { onStart: () => setLoading(true), onFinish: () => setLoading(false) },
                                );
                            }}
                        >
                            <label className="clinic-field">
                                Retained patient number (required)
                                <input
                                    name="number"
                                    value={targetNumber}
                                    onChange={(event) => setTargetNumber(event.target.value)}
                                    inputMode="numeric"
                                    pattern="[1-9][0-9]{0,18}"
                                    required
                                    aria-invalid={Boolean(mergeError)}
                                />
                            </label>
                            {mergeError && (
                                <p className="clinic-error" role="alert">
                                    {mergeError}
                                </p>
                            )}
                            <button type="submit" className="clinic-button clinic-secondary" disabled={loading}>
                                Review merge
                            </button>
                        </form>
                    </section>
                )}
            </div>
            <section className="clinic-card clinic-stack" aria-labelledby="record-events-title">
                <h2 id="record-events-title">Record history</h2>
                {events?.length ? (
                    <ol className="clinic-stack">
                        {events.map((event) => (
                            <li key={event.id}>
                                <strong>
                                    {event.kind === 'archive'
                                        ? 'Archived'
                                        : event.kind === 'restore'
                                          ? 'Restored'
                                          : `Merged patient #${event.patientNumber} into #${event.targetNumber}`}
                                </strong>
                                <p>{event.reason}</p>
                                <p className="clinic-muted">
                                    {event.actor} ·{' '}
                                    <time dateTime={event.createdAt}>{clinicTime.dateTime(event.createdAt)}</time>
                                </p>
                                {event.kind === 'merge' && event.patientId !== patient.id && (
                                    <Link className="patient-text-link" href={`/patients/${event.patientId}`}>
                                        View archived source
                                    </Link>
                                )}
                            </li>
                        ))}
                    </ol>
                ) : (
                    <p className="clinic-muted">No archive, restore or merge events.</p>
                )}
            </section>
        </ClinicShell>
    );
}
