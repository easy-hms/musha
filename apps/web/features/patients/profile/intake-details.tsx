import { Form, Link } from '@inertiajs/react';
import { useState } from 'react';
import { focusFormError } from '../../../platform/clinic-shell';
import { Empty } from '../../../platform/ui/empty';
import { CoverageFields, policyholderLabel, ReferralFields, referralSourceLabel } from '../onboarding/fields';
import '../onboarding/onboarding.css';

export interface Coverage {
    id: number;
    provider: string;
    plan: string | null;
    memberId: string;
    relationship: string;
    policyholder: string | null;
    status: string;
    superseded: boolean;
    supersedesId: number | null;
    correctionReason: string | null;
}

export interface Referral {
    id: number;
    source: string;
    referrer: string | null;
    date: string | null;
    reason?: string;
    visitId: number | null;
    superseded: boolean;
    supersedesId: number | null;
    correctionReason?: string;
}

export interface ReferralDocument {
    id: number;
    referralId: number;
    name: string;
}

export function PatientIntakeDetails({
    patientId,
    coverages,
    referrals,
    canViewVisit,
    today,
    documents,
    canManageReferral,
    archived,
}: {
    patientId: number;
    coverages: Coverage[];
    referrals: Referral[];
    canViewVisit: boolean;
    today: string;
    documents: ReferralDocument[];
    canManageReferral: boolean;
    archived: boolean;
}) {
    const [coverageRevision, setCoverageRevision] = useState(0);
    const [referralRevision, setReferralRevision] = useState(0);
    return (
        <div className="clinic-workspace">
            <section className="clinic-card intake-details-panel" aria-labelledby="profile-insurance-heading">
                <h2 id="profile-insurance-heading">Insurance coverage</h2>
                {coverages.length ? (
                    <ul className="intake-records">
                        {coverages.map((coverage) => (
                            <li key={coverage.id}>
                                <header>
                                    <strong>{coverage.provider}</strong>
                                    <span className="clinic-badge">
                                        {coverage.superseded
                                            ? 'Superseded'
                                            : coverage.status === 'recorded'
                                              ? 'Recorded · not verified'
                                              : coverage.status}
                                    </span>
                                </header>
                                {coverage.plan && <p>{coverage.plan}</p>}
                                <p className="clinic-muted">Member ID: {coverage.memberId}</p>
                                <p className="clinic-muted">
                                    Policyholder: {coverage.policyholder ?? policyholderLabel(coverage.relationship)}
                                </p>
                                {coverage.supersedesId && (
                                    <p>
                                        Corrects insurance entry #{coverage.supersedesId}: {coverage.correctionReason}
                                    </p>
                                )}
                                {!archived && !coverage.superseded && (
                                    <Link
                                        className="patient-text-link"
                                        href={`/patients/${patientId}/coverages/${coverage.id}/correction`}
                                    >
                                        Correct insurance
                                    </Link>
                                )}
                            </li>
                        ))}
                    </ul>
                ) : (
                    <Empty title="No insurance on file" />
                )}
                {!archived && (
                    <details>
                        <summary>Add insurance</summary>
                        <Form
                            action={`/patients/${patientId}/coverages`}
                            method="post"
                            id="add-coverage-form"
                            className="clinic-stack"
                            onSuccess={() => setCoverageRevision((revision) => revision + 1)}
                            onError={() => focusFormError('add-coverage-form')}
                        >
                            {({ errors, processing }) => (
                                <>
                                    <CoverageFields key={coverageRevision} errors={errors} />
                                    <div>
                                        <button type="submit" className="clinic-button" disabled={processing}>
                                            Save insurance
                                        </button>
                                    </div>
                                </>
                            )}
                        </Form>
                    </details>
                )}
            </section>
            <section className="clinic-card intake-details-panel" aria-labelledby="profile-referral-heading">
                <h2 id="profile-referral-heading">Referrals</h2>
                {referrals.length ? (
                    <ul className="intake-records">
                        {referrals.map((referral) => (
                            <li key={referral.id}>
                                <strong>{referral.referrer ?? referralSourceLabel(referral.source)}</strong>
                                {referral.superseded && <span className="clinic-badge">Superseded</span>}
                                <p className="clinic-muted">
                                    {referralSourceLabel(referral.source)}
                                    {referral.date && (
                                        <>
                                            {' '}
                                            · <time dateTime={referral.date}>{referral.date}</time>
                                        </>
                                    )}
                                </p>
                                {referral.reason && <p>{referral.reason}</p>}
                                {referral.supersedesId && (
                                    <p>
                                        Corrects referral #{referral.supersedesId}
                                        {referral.correctionReason && `: ${referral.correctionReason}`}
                                    </p>
                                )}
                                {canViewVisit && referral.visitId && (
                                    <Link className="clinic-muted underline" href={`/visits/${referral.visitId}`}>
                                        Visit #{referral.visitId}
                                    </Link>
                                )}
                                {canManageReferral && (
                                    <ReferralFiles
                                        patientId={patientId}
                                        referral={referral}
                                        archived={archived}
                                        documents={documents.filter((document) => document.referralId === referral.id)}
                                    />
                                )}
                            </li>
                        ))}
                    </ul>
                ) : (
                    <Empty title="No referrals on file" />
                )}
                {!archived && (
                    <details>
                        <summary>Add referral</summary>
                        <Form
                            action={`/patients/${patientId}/referrals`}
                            method="post"
                            id="add-referral-form"
                            className="clinic-stack"
                            onSuccess={() => setReferralRevision((revision) => revision + 1)}
                            onError={() => focusFormError('add-referral-form')}
                        >
                            {({ errors, processing }) => (
                                <>
                                    <ReferralFields key={referralRevision} errors={errors} today={today} />
                                    <div>
                                        <button type="submit" className="clinic-button" disabled={processing}>
                                            Save referral
                                        </button>
                                    </div>
                                </>
                            )}
                        </Form>
                    </details>
                )}
            </section>
        </div>
    );
}

function ReferralFiles({
    patientId,
    referral,
    archived,
    documents,
}: {
    patientId: number;
    referral: Referral;
    archived: boolean;
    documents: ReferralDocument[];
}) {
    const path = `/patients/${patientId}/referrals/${referral.id}`;
    return (
        <div className="clinic-stack">
            {!!documents.length && (
                <ul aria-label="Private referral documents">
                    {documents.map(({ id, name }) => (
                        <li key={id}>
                            <a className="patient-text-link" href={`${path}/documents/${id}`}>
                                {name}
                            </a>
                        </li>
                    ))}
                </ul>
            )}
            {!archived && (
                <>
                    {!referral.superseded && (
                        <Link className="patient-text-link" href={`${path}/correction`}>
                            Correct referral
                        </Link>
                    )}
                    <details>
                        <summary>Attach private document</summary>
                        <Form
                            action={`${path}/documents`}
                            method="post"
                            encType="multipart/form-data"
                            errorBag={`document${referral.id}`}
                            aria-label={`Attach document to referral ${referral.id}`}
                            resetOnSuccess={['document']}
                        >
                            {({ processing, errors }) => (
                                <div className="clinic-stack">
                                    <label className="clinic-field">
                                        Referral document (PDF, JPEG or PNG; maximum 8 MB)
                                        <input
                                            name="document"
                                            type="file"
                                            accept="application/pdf,image/jpeg,image/png"
                                            required
                                            aria-invalid={Boolean(errors.document)}
                                        />
                                    </label>
                                    {errors.document && (
                                        <p className="clinic-error" role="alert">
                                            {errors.document}
                                        </p>
                                    )}
                                    <button
                                        type="submit"
                                        className="clinic-button clinic-secondary"
                                        disabled={processing}
                                    >
                                        Attach document
                                    </button>
                                </div>
                            )}
                        </Form>
                    </details>
                </>
            )}
        </div>
    );
}
