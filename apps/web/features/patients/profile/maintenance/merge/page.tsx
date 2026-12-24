import { Form, Head, Link } from '@inertiajs/react';
import { ClinicShell } from '../../../../../ui/clinic-shell';
import { PatientBreadcrumb, type PatientIdentity } from '../../dashboard';

export default function ConfirmPatientMerge({
    patient,
    target,
    sourceVersion,
    targetVersion,
    sourcePhone,
    targetPhone,
    sourceEmail,
    targetEmail,
}: {
    patient: PatientIdentity;
    target: PatientIdentity;
    sourceVersion: number;
    targetVersion: number;
    sourcePhone: string | null;
    targetPhone: string | null;
    sourceEmail: string | null;
    targetEmail: string | null;
}) {
    const path = `/patients/${patient.id}`;
    const records = [
        { record: patient, phone: sourcePhone, email: sourceEmail, label: 'Duplicate to archive' },
        { record: target, phone: targetPhone, email: targetEmail, label: 'Record to keep' },
    ];
    return (
        <ClinicShell active="patients">
            <Head title="Review patient merge" />
            <PatientBreadcrumb patient={patient} current="Review merge" />
            <header className="clinic-heading">
                <h1>Review patient merge</h1>
            </header>
            <div className="clinic-workspace">
                {records.map(({ record, phone, email, label }) => (
                    <section className="clinic-card clinic-stack" key={record.id}>
                        <h2>{label}</h2>
                        <Link className="patient-text-link" href={`/patients/${record.id}`}>
                            {record.firstName} {record.lastName} · Patient #{record.number}
                        </Link>
                        <dl className="clinic-details">
                            <div>
                                <dt>Born</dt>
                                <dd>
                                    <time dateTime={record.birthDate}>{record.birthDate}</time>
                                </dd>
                            </div>
                            <div>
                                <dt>Phone</dt>
                                <dd>{phone ?? 'Not recorded'}</dd>
                            </div>
                            <div>
                                <dt>Email</dt>
                                <dd>{email ?? 'Not recorded'}</dd>
                            </div>
                        </dl>
                    </section>
                ))}
            </div>
            <section className="clinic-card clinic-stack" aria-labelledby="confirm-merge-title">
                <h2 id="confirm-merge-title">Confirm duplicate merge</h2>
                <p>
                    Appointments, visits, insurance and referrals move to patient #{target.number}. That patient’s name,
                    birth date and contact details are kept. The duplicate’s original identity and change history remain
                    available in the archive. The merge cannot be undone here.
                </p>
                <Form
                    action={`${path}/merge/${target.id}`}
                    method="post"
                    className="clinic-stack"
                    aria-labelledby="confirm-merge-title"
                    onBefore={() => window.confirm(`Merge patient #${patient.number} into patient #${target.number}?`)}
                >
                    {({ errors, processing }) => (
                        <>
                            <input type="hidden" name="sourceVersion" value={sourceVersion} />
                            <input type="hidden" name="targetVersion" value={targetVersion} />
                            <label className="clinic-field">
                                Why these records are duplicates (required)
                                <textarea
                                    name="reason"
                                    maxLength={500}
                                    required
                                    aria-invalid={Boolean(errors.reason)}
                                />
                            </label>
                            {(errors.merge || errors.reason) && (
                                <p className="clinic-error" role="alert">
                                    {errors.merge || errors.reason}
                                </p>
                            )}
                            <div className="clinic-actions">
                                <button type="submit" className="clinic-button" disabled={processing}>
                                    Merge duplicate
                                </button>
                                <Link className="clinic-button clinic-secondary" href={`${path}/maintenance`}>
                                    Cancel
                                </Link>
                            </div>
                        </>
                    )}
                </Form>
            </section>
        </ClinicShell>
    );
}
