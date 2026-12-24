import { Form, Link } from '@inertiajs/react';
import { ExamDisclosure } from './exam-disclosure';
import { useClinicTime } from '../../ui/clinic-time';

interface SignedRecord {
    id: string;
    reason: string;
    signer: string;
    createdAt: string;
}

export interface FollowUp {
    amendments: (SignedRecord & { section: string; correction: string })[] | null;
    referrals: (SignedRecord & { number: number; recipient: string; urgency: string })[] | null;
}

const sections = {
    history: 'History',
    findings: 'Findings or measurements',
    assessment: 'Assessment',
    plan: 'Plan or advice',
    other: 'Other',
};

export function ClinicalFollowUp({ visitId, followUp }: { visitId: string; followUp: FollowUp }) {
    return (
        <section className="exam-sections" aria-label="Clinical follow-up">
            <ExamDisclosure primary title="Exam amendments" recorded={Boolean(followUp.amendments?.length)}>
                <p className="clinic-muted">
                    Sign an addendum to correct or clarify the exam. The original exam, structured readings and
                    prescriptions stay unchanged.
                </p>
                {!!followUp.amendments?.length && (
                    <ol className="clinic-stack">
                        {followUp.amendments.map((record) => (
                            <li key={record.id}>
                                <strong>{sections[record.section as keyof typeof sections] ?? record.section}</strong>
                                <p className="whitespace-pre-wrap">{record.correction}</p>
                                <p className="whitespace-pre-wrap">Reason: {record.reason}</p>
                                <Signature record={record} />
                            </li>
                        ))}
                    </ol>
                )}
                <Form
                    action={`/visits/${visitId}/exam/amendments`}
                    method="post"
                    className="clinic-stack"
                    aria-label="Exam amendments"
                    errorBag="amendment"
                    resetOnSuccess={['correction', 'reason']}
                >
                    {({ processing, errors }) => (
                        <>
                            <label className="clinic-field">
                                Exam section
                                <select name="section" required>
                                    {Object.entries(sections).map(([value, label]) => (
                                        <option key={value} value={value}>
                                            {label}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <TextArea
                                name="correction"
                                label="Corrected information"
                                maxLength={5000}
                                error={errors.correction}
                            />
                            <TextArea
                                name="reason"
                                label="Reason for amendment"
                                maxLength={1000}
                                error={errors.reason}
                            />
                            {errors.section && (
                                <p className="clinic-error" role="alert">
                                    {errors.section}
                                </p>
                            )}
                            <button className="clinic-button" type="submit" disabled={processing}>
                                Sign amendment
                            </button>
                        </>
                    )}
                </Form>
            </ExamDisclosure>
            <ExamDisclosure primary title="Outgoing referrals" recorded={Boolean(followUp.referrals?.length)}>
                <p className="clinic-muted">
                    Issue a signed referral linked to this exam. The app records it locally; it does not send it to the
                    recipient.
                </p>
                {!!followUp.referrals?.length && (
                    <ol className="clinic-stack">
                        {followUp.referrals.map((record) => (
                            <li key={record.id}>
                                <strong>
                                    Referral #{record.number} · {record.recipient} ·{' '}
                                    {record.urgency === 'urgent' ? 'Urgent' : 'Routine'}
                                </strong>
                                <p className="whitespace-pre-wrap">{record.reason}</p>
                                <Signature record={record} />
                                <div className="clinic-actions">
                                    <Link
                                        className="exam-link"
                                        href={`/visits/${visitId}/outgoing-referrals/${record.id}/print`}
                                    >
                                        Open print-ready referral
                                    </Link>
                                    <a
                                        className="exam-link"
                                        href={`/visits/${visitId}/outgoing-referrals/${record.id}/letter`}
                                    >
                                        Download referral letter
                                    </a>
                                </div>
                            </li>
                        ))}
                    </ol>
                )}
                <Form
                    action={`/visits/${visitId}/outgoing-referrals`}
                    method="post"
                    className="clinic-stack"
                    aria-label="Outgoing referrals"
                    errorBag="outgoingReferral"
                    resetOnSuccess={['recipient', 'reason']}
                >
                    {({ processing, errors }) => (
                        <>
                            <label className="clinic-field">
                                Recipient (required)
                                <input
                                    name="recipient"
                                    required
                                    maxLength={200}
                                    aria-invalid={Boolean(errors.recipient)}
                                />
                            </label>
                            {errors.recipient && (
                                <p className="clinic-error" role="alert">
                                    {errors.recipient}
                                </p>
                            )}
                            <label className="clinic-field">
                                Urgency
                                <select name="urgency" required>
                                    <option value="routine">Routine</option>
                                    <option value="urgent">Urgent</option>
                                </select>
                            </label>
                            {errors.urgency && (
                                <p className="clinic-error" role="alert">
                                    {errors.urgency}
                                </p>
                            )}
                            <TextArea name="reason" label="Clinical reason" maxLength={5000} error={errors.reason} />
                            <button className="clinic-button" type="submit" disabled={processing}>
                                Issue referral
                            </button>
                        </>
                    )}
                </Form>
            </ExamDisclosure>
        </section>
    );
}

function Signature({ record }: { record: SignedRecord }) {
    const clinicTime = useClinicTime();
    return (
        <p className="clinic-muted">
            Signed by {record.signer} · <time dateTime={record.createdAt}>{clinicTime.dateTime(record.createdAt)}</time>
        </p>
    );
}

function TextArea({
    name,
    label,
    maxLength,
    error,
}: {
    name: string;
    label: string;
    maxLength: number;
    error?: string;
}) {
    return (
        <div className="clinic-field">
            <label>
                {label} (required)
                <textarea name={name} maxLength={maxLength} required aria-invalid={Boolean(error)} />
            </label>
            {error && (
                <p className="clinic-error" role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}
