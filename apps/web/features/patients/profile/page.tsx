import { Form, Head, Link } from '@inertiajs/react';
import { ClinicShell } from '../../../ui/clinic-shell';
import { ActivityPreview, DemographicsHistory, PatientBreadcrumb } from './dashboard';
import type { ActivityEntry, DemographicsChange, PatientIdentity } from './dashboard';
import { PatientIntakeDetails, type Coverage, type Referral, type ReferralDocument } from './intake-details';

interface Props {
    patient: PatientIdentity;
    phone: string | null;
    email: string | null;
    coverages: Coverage[] | null;
    referrals: Referral[] | null;
    canViewVisit: boolean;
    today: string;
    activity: { upcoming: ActivityEntry[] | null; past: ActivityEntry[] | null; visits: ActivityEntry[] | null };
    demographicsChanges: DemographicsChange[] | null;
    documents: ReferralDocument[] | null;
    canManageReferral: boolean;
    mergedIntoNumber: number | null;
}

export default function PatientProfile({
    patient,
    phone,
    email,
    coverages,
    referrals,
    canViewVisit,
    today,
    activity,
    demographicsChanges,
    documents,
    canManageReferral,
    mergedIntoNumber,
}: Props) {
    const name = `${patient.firstName} ${patient.lastName}`;
    const profile = `/patients/${patient.id}`;
    return (
        <ClinicShell active="patients">
            <Head title={`Patient #${patient.number}`} />
            <PatientBreadcrumb patient={patient} />
            <header className="clinic-heading clinic-heading-action">
                <div>
                    <h1>{name}</h1>
                    <p>Patient #{patient.number} · Overview</p>
                </div>
                <div className="clinic-actions">
                    <Link href={`${profile}/maintenance`} className="clinic-button clinic-secondary">
                        Record maintenance
                    </Link>
                    {!patient.archivedAt && (
                        <>
                            {!!activity.upcoming?.length && (
                                <Link href={`${profile}/appointments/new`} className="clinic-button clinic-secondary">
                                    Schedule appointment
                                </Link>
                            )}
                            <Form action={`${profile}/check-in`} method="post">
                                {({ processing }) => (
                                    <button type="submit" className="clinic-button" disabled={processing}>
                                        Check in
                                    </button>
                                )}
                            </Form>
                        </>
                    )}
                </div>
            </header>
            {patient.archivedAt && (
                <p className="clinic-badge">
                    {patient.mergedIntoId ? (
                        <Link href={`/patients/${patient.mergedIntoId}`} className="patient-text-link">
                            Merged into patient #{mergedIntoNumber}
                        </Link>
                    ) : (
                        'Archived · read-only patient profile'
                    )}
                </p>
            )}
            <div className="clinic-stack">
                <section className="clinic-card clinic-stack" aria-labelledby="identity-title">
                    <div className="clinic-heading-action">
                        <h2 id="identity-title">Identity and contact</h2>
                        {!patient.archivedAt && (
                            <Link className="patient-text-link" href={`${profile}/edit`}>
                                Edit patient details
                            </Link>
                        )}
                    </div>
                    <dl className="clinic-details patient-identity-details">
                        <div>
                            <dt>Date of birth</dt>
                            <dd>
                                <time dateTime={patient.birthDate}>{patient.birthDate}</time>
                            </dd>
                        </div>
                        <div>
                            <dt>Phone</dt>
                            <dd>{phone ?? 'Not provided'}</dd>
                        </div>
                        <div>
                            <dt>Email</dt>
                            <dd>{email ?? 'Not provided'}</dd>
                        </div>
                    </dl>
                </section>
                <Link href={`${profile}/appointments`} className="patient-text-link">
                    Manage appointments and recalls
                </Link>
                <div className="patient-activity-grid">
                    <ActivityPreview
                        id="upcoming-title"
                        title="Upcoming appointments"
                        rows={activity.upcoming}
                        emptyMessage="Nothing scheduled"
                        emptyDescription="This patient has no upcoming appointments."
                        emptyIcon="calendar"
                        emptyActionHref={patient.archivedAt ? undefined : `${profile}/appointments/new`}
                        href={`${profile}/appointments?period=upcoming&status=scheduled`}
                        linkLabel="View upcoming appointments"
                    />
                    <ActivityPreview
                        id="past-title"
                        title="Previous appointments"
                        rows={activity.past}
                        emptyMessage="No past bookings"
                        emptyDescription="Previous appointments will appear here."
                        emptyIcon="history"
                        href={`${profile}/appointments?period=past`}
                        linkLabel="View previous appointments"
                    />
                    <ActivityPreview
                        id="visits-title"
                        title="Recent visits"
                        rows={activity.visits}
                        emptyMessage="No visits recorded"
                        emptyDescription="Visits appear here after the patient is checked in."
                        emptyIcon="history"
                        href={`${profile}/visits`}
                        linkLabel="View visit history"
                        canViewVisit={canViewVisit}
                    />
                </div>
                <PatientIntakeDetails
                    patientId={patient.id}
                    coverages={coverages ?? []}
                    referrals={referrals ?? []}
                    canViewVisit={canViewVisit}
                    today={today}
                    documents={documents ?? []}
                    canManageReferral={canManageReferral}
                    archived={Boolean(patient.archivedAt)}
                />
                <DemographicsHistory changes={demographicsChanges} />
            </div>
        </ClinicShell>
    );
}
