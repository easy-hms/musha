import type { ReactNode } from 'react';
import { Empty } from '../../platform/ui/empty';
import {
    backgroundFields,
    eyes,
    hasMeasurement,
    historyFields,
    measurementFields,
    planFields,
    readingKinds,
    type Exam,
    type ExamDraft,
} from './exam-data';
import { ExamDisclosure } from './exam-disclosure';
import { binocularFields, ocularFields } from './health-data';

export function ExamSummary({
    draft,
    exam,
    collapsible = false,
}: {
    draft: ExamDraft;
    exam: Exam;
    collapsible?: boolean;
}) {
    const history = [...historyFields, ...backgroundFields].filter(({ name }) => draft[name].trim());
    const plan = planFields.filter(({ name }) => draft[name].trim());
    const readings = draft.readings.filter((reading) => reading.notMeasured || hasMeasurement(reading));
    const binocular = binocularFields.filter(({ name }) => draft.binocular[name].trim());
    const ocular = draft.ocular.filter(
        (finding) => finding.notExamined || ocularFields.some(({ name }) => finding[name].trim()),
    );
    const legacy = Boolean(exam.history || exam.findings);
    return (
        <div className={collapsible ? 'exam-sections' : 'clinic-stack'}>
            <SummarySection title="History" recorded={history.length > 0} collapsible={collapsible}>
                <dl className="clinic-details">
                    {history.map(({ name, label }) => (
                        <div key={name}>
                            <dt>{label}</dt>
                            <dd>{draft[name]}</dd>
                        </div>
                    ))}
                </dl>
            </SummarySection>
            <SummarySection title="Vision & refraction" recorded={readings.length > 0} collapsible={collapsible}>
                <div className="exam-eye-grid">
                    {readings.map((reading) => (
                        <div className="exam-eye" key={`${reading.kind}-${reading.eye}`}>
                            <h4>
                                {readingKinds.find(({ value }) => value === reading.kind)?.label} ·{' '}
                                {eyes.find(({ value }) => value === reading.eye)?.label}
                            </h4>
                            {reading.notMeasured ? (
                                <p className="clinic-muted">Not measured</p>
                            ) : (
                                <dl className="clinic-details exam-reading-grid">
                                    {measurementFields
                                        .filter(({ name }) => reading[name].trim())
                                        .map(({ name, label }) => (
                                            <div key={name}>
                                                <dt>{label}</dt>
                                                <dd>{reading[name]}</dd>
                                            </div>
                                        ))}
                                </dl>
                            )}
                        </div>
                    ))}
                </div>
            </SummarySection>
            <SummarySection title="Binocular vision" recorded={binocular.length > 0} collapsible={collapsible}>
                <dl className="clinic-details">
                    {binocular.map(({ name, label }) => (
                        <div key={name}>
                            <dt>{label}</dt>
                            <dd>{draft.binocular[name]}</dd>
                        </div>
                    ))}
                </dl>
            </SummarySection>
            <SummarySection title="Ocular health" recorded={ocular.length > 0} collapsible={collapsible}>
                <div className="exam-eye-grid">
                    {ocular.map((finding) => (
                        <div className="exam-eye" key={finding.eye}>
                            <h4>{eyes.find(({ value }) => value === finding.eye)?.label}</h4>
                            {finding.notExamined ? (
                                <p className="clinic-muted">Not examined</p>
                            ) : (
                                <dl className="clinic-details">
                                    {ocularFields
                                        .filter(({ name }) => finding[name].trim())
                                        .map(({ name, label }) => (
                                            <div key={name}>
                                                <dt>{label}</dt>
                                                <dd>{finding[name]}</dd>
                                            </div>
                                        ))}
                                </dl>
                            )}
                        </div>
                    ))}
                </div>
            </SummarySection>
            <SummarySection
                title="Assessment & plan"
                recorded={plan.length > 0 || Boolean(draft.recallDate)}
                collapsible={collapsible}
            >
                <dl className="clinic-details">
                    {plan.map(({ name, label }) => (
                        <div key={name}>
                            <dt>{label}</dt>
                            <dd>{draft[name]}</dd>
                        </div>
                    ))}
                    {draft.recallDate && (
                        <div>
                            <dt>Recommended recall</dt>
                            <dd>
                                <time dateTime={draft.recallDate}>{draft.recallDate}</time>
                            </dd>
                        </div>
                    )}
                </dl>
            </SummarySection>
            {legacy && <LegacyNotes exam={exam} collapsible={collapsible} />}
            {!collapsible &&
                !history.length &&
                !plan.length &&
                !draft.recallDate &&
                !readings.length &&
                !binocular.length &&
                !ocular.length &&
                !legacy && <Empty title="No clinical details or measurements recorded" />}
        </div>
    );
}

function SummarySection({
    title,
    children,
    recorded,
    collapsible,
}: {
    title: string;
    children: ReactNode;
    recorded: boolean;
    collapsible: boolean;
}) {
    if (collapsible) {
        return (
            <ExamDisclosure primary title={title} recorded={recorded}>
                {recorded ? children : <p className="clinic-muted">No entries were recorded in this section.</p>}
            </ExamDisclosure>
        );
    }
    if (!recorded) return null;
    return (
        <section className="exam-summary-section" aria-label={title}>
            <h3>{title}</h3>
            {children}
        </section>
    );
}

export function LegacyNotes({ exam, collapsible = false }: { exam: Exam; collapsible?: boolean }) {
    if (!exam.history && !exam.findings) return null;
    return (
        <SummarySection title="Original exam notes" recorded collapsible={collapsible}>
            <dl className="clinic-details">
                {exam.history && (
                    <div>
                        <dt>Clinical history</dt>
                        <dd>{exam.history}</dd>
                    </div>
                )}
                {exam.findings && (
                    <div>
                        <dt>Exam findings</dt>
                        <dd>{exam.findings}</dd>
                    </div>
                )}
            </dl>
        </SummarySection>
    );
}
