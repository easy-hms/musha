import { Form, Head, Link } from '@inertiajs/react';
import { ClinicShell } from '../../../../../platform/clinic-shell';
import { CoverageFields, ReferralFields } from '../../../onboarding/fields';
import { PatientBreadcrumb, type PatientIdentity } from '../../dashboard';
import type { Coverage, Referral } from '../../intake-details';

export default function CorrectIntakeEntry({
    patient,
    today,
    coverage,
    referral,
}: {
    patient: PatientIdentity;
    today: string;
    coverage?: Coverage;
    referral?: Referral;
}) {
    const profile = `/patients/${patient.id}`;
    const title = coverage ? 'Correct insurance' : 'Correct referral';
    const entry = coverage ? `coverages/${coverage.id}` : `referrals/${referral?.id}`;
    return (
        <ClinicShell active="patients">
            <Head title={title} />
            <PatientBreadcrumb patient={patient} current={title} />
            <header className="clinic-heading">
                <h1 id="correction-title">{title}</h1>
                <p>
                    {patient.firstName} {patient.lastName} · Patient #{patient.id}
                </p>
            </header>
            <section className="clinic-card patient-profile-form">
                <p className="clinic-muted">
                    The correction becomes the latest entry. The original entry and its history are retained.
                </p>
                <Form
                    action={`${profile}/${entry}/correction`}
                    method="post"
                    className="clinic-stack"
                    aria-labelledby="correction-title"
                >
                    {({ errors, processing }) => (
                        <>
                            {coverage ? (
                                <CoverageFields errors={errors} values={coverage} />
                            ) : (
                                <ReferralFields errors={errors} today={today} values={referral} />
                            )}
                            <label className="clinic-field">
                                Reason for correction (required)
                                <textarea
                                    name="correctionReason"
                                    maxLength={500}
                                    required
                                    aria-invalid={Boolean(errors.correctionReason)}
                                />
                            </label>
                            {errors.correctionReason && (
                                <p className="clinic-error" role="alert">
                                    {errors.correctionReason}
                                </p>
                            )}
                            <div className="clinic-actions">
                                <button type="submit" className="clinic-button" disabled={processing}>
                                    Save correction
                                </button>
                                <Link className="clinic-button clinic-secondary" href={profile}>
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
