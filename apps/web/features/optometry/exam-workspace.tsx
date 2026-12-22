import { Link, useForm } from '@inertiajs/react';
import { useId, useRef, useState } from 'react';
import { Progress } from '../../platform/ui/progress';
import {
    backgroundFields,
    hasMeasurement,
    historyFields,
    measurementFields,
    planFields,
    toDraft,
    type DraftReading,
    type Exam,
    type ExamDraft,
} from './exam-data';
import { ExamDisclosure } from './exam-disclosure';
import { ExamSummary, LegacyNotes } from './exam-summary';
import { ocularFields, type OcularDraft } from './health-data';
import { BinocularFields, OcularFields } from './health-fields';
import { ReadingFields } from './reading-fields';
import './exam.css';

const invalidControl = 'input:invalid, textarea:invalid, select:invalid';

function revealField(target: Element | null | undefined) {
    for (
        let disclosure = target?.closest('details');
        disclosure;
        disclosure = disclosure.parentElement?.closest('details')
    ) {
        disclosure.open = true;
    }
}

export function FinalizedExam({ exam, collapsible }: { exam: Exam; collapsible: boolean }) {
    return <ExamSummary draft={toDraft(exam)} exam={exam} collapsible={collapsible} />;
}

export function ExamWorkspace({ visitId, exam }: { visitId: number; exam: Exam }) {
    const form = useForm<ExamDraft>(toDraft(exam));
    const formRef = useRef<HTMLFormElement>(null);
    const reviewHeading = useRef<HTMLHeadingElement>(null);
    const reviewButton = useRef<HTMLButtonElement>(null);
    const reviewHelpId = useId();
    const [reviewing, setReviewing] = useState(false);
    const errors = form.errors as Record<string, string | undefined>;
    const formError = errors.examVersion || errors.intent || errors.readings || errors.ocular || errors.review;
    const backgroundRecorded = backgroundFields.some(({ name }) => Boolean(form.data[name].trim()));
    const sections = {
        history: backgroundRecorded || historyFields.some(({ name }) => Boolean(form.data[name].trim())),
        vision: form.data.readings.some((reading) => reading.notMeasured || hasMeasurement(reading)),
        binocular: Object.values(form.data.binocular).some((value) => Boolean(value.trim())),
        ocular: form.data.ocular.some(
            (finding) => finding.notExamined || ocularFields.some(({ name }) => Boolean(finding[name].trim())),
        ),
        plan: Boolean(form.data.recallDate) || planFields.some(({ name }) => Boolean(form.data[name].trim())),
    };
    const sectionEntries = Object.values(sections);
    const hasClinicalEntry =
        sections.history ||
        sections.binocular ||
        sections.plan ||
        Boolean(exam.history?.trim() || exam.findings?.trim()) ||
        form.data.readings.some((reading) => !reading.notMeasured && hasMeasurement(reading)) ||
        form.data.ocular.some(
            (finding) => !finding.notExamined && ocularFields.some(({ name }) => Boolean(finding[name].trim())),
        );

    function updateReading(index: number, update: Partial<DraftReading>) {
        form.setData(
            'readings',
            form.data.readings.map((reading, position) => (position === index ? { ...reading, ...update } : reading)),
        );
    }

    function submit(intent: ExamDraft['intent']) {
        form.transform((draft) => ({
            ...draft,
            intent,
            ocular: draft.ocular.map((finding) =>
                finding.notExamined
                    ? { eye: finding.eye, notExamined: true }
                    : {
                          ...finding,
                          ...Object.fromEntries(ocularFields.map(({ name }) => [name, finding[name].trim() || null])),
                      },
            ),
            readings: draft.readings.map((reading) =>
                reading.notMeasured
                    ? {
                          kind: reading.kind,
                          eye: reading.eye,
                          notMeasured: true,
                      }
                    : {
                          ...reading,
                          ...Object.fromEntries(
                              measurementFields.map(({ name }) => [name, reading[name].trim() || null]),
                          ),
                      },
            ),
        }));
        form.post(`/visits/${visitId}/exam`, {
            preserveScroll: true,
            onSuccess(page) {
                const updated = toDraft(page.props.exam as Exam);
                form.setData(updated);
                form.setDefaults(updated);
            },
            onError() {
                setReviewing(false);
                requestAnimationFrame(() => {
                    const target = formRef.current?.querySelector<HTMLElement>(
                        '[data-exam-error], [aria-invalid="true"]',
                    );
                    revealField(target);
                    target?.focus();
                });
            },
        });
    }

    function updateOcular(index: number, update: Partial<OcularDraft>) {
        form.setData(
            'ocular',
            form.data.ocular.map((finding, position) => (position === index ? { ...finding, ...update } : finding)),
        );
    }

    function notes(fields: typeof historyFields | typeof backgroundFields | typeof planFields) {
        return fields.map(({ name, label, maxLength }) => (
            <div key={name} className="clinic-field">
                <label htmlFor={name}>{label}</label>
                <textarea
                    id={name}
                    name={name}
                    value={form.data[name]}
                    rows={2}
                    maxLength={maxLength}
                    onChange={(event) => form.setData(name, event.target.value)}
                    aria-invalid={Boolean(errors[name])}
                    aria-describedby={errors[name] ? `${name}-error` : undefined}
                />
                {errors[name] && (
                    <p id={`${name}-error`} className="clinic-error">
                        {errors[name]}
                    </p>
                )}
            </div>
        ));
    }

    return (
        <div className="clinic-stack">
            <Progress
                label="Exam sections with entries"
                value={sectionEntries.filter(Boolean).length}
                max={sectionEntries.length}
                description="Record what’s relevant to this visit. Not every section needs an entry."
            />
            {reviewing && (
                <section className="clinic-stack" aria-labelledby="exam-review-heading">
                    <div>
                        <h3 id="exam-review-heading" ref={reviewHeading} tabIndex={-1}>
                            Review before finalizing
                        </h3>
                        <p className="clinic-muted">
                            Check the recorded values and the correct eye. Finalizing makes this exam read-only.
                        </p>
                    </div>
                    <ExamSummary draft={form.data} exam={exam} />
                    <div className="clinic-actions">
                        <button
                            type="button"
                            className="clinic-button clinic-secondary"
                            disabled={form.processing}
                            onClick={() => {
                                setReviewing(false);
                                requestAnimationFrame(() => reviewButton.current?.focus());
                            }}
                        >
                            Back to editing
                        </button>
                        <button
                            type="button"
                            className="clinic-button"
                            disabled={form.processing || !hasClinicalEntry}
                            onClick={() => submit('finalize')}
                        >
                            {form.processing ? 'Finalizing…' : 'Finalize exam'}
                        </button>
                    </div>
                </section>
            )}
            <div hidden={reviewing}>
                <form
                    ref={formRef}
                    className="clinic-stack"
                    aria-label="Optometry exam draft"
                    action={`/visits/${visitId}/exam`}
                    method="post"
                    onInvalidCapture={(event) => {
                        const firstInvalid = event.currentTarget.querySelector(invalidControl);
                        if (event.target === firstInvalid) revealField(firstInvalid);
                    }}
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (!form.processing && !errors.examVersion) submit('draft');
                    }}
                >
                    {formError && (
                        <p role="alert" tabIndex={-1} data-exam-error className="clinic-error">
                            {formError}{' '}
                            {errors.examVersion && (
                                <Link className="exam-link" href={`/visits/${visitId}`}>
                                    Reload saved exam
                                </Link>
                            )}
                        </p>
                    )}
                    <LegacyNotes exam={exam} />
                    <section className="exam-sections" aria-label="Exam sections">
                        <ExamDisclosure primary title="History" initiallyOpen recorded={sections.history}>
                            {notes(historyFields)}
                            <ExamDisclosure title="Background, medications and allergies" recorded={backgroundRecorded}>
                                {notes(backgroundFields)}
                            </ExamDisclosure>
                        </ExamDisclosure>
                        <ExamDisclosure primary title="Vision & refraction" recorded={sections.vision}>
                            <p className="clinic-muted">
                                Leave unrecorded values blank. Use “Not measured” to explicitly record that an eye was
                                not tested. Enter acuity in the notation used in clinic.
                            </p>
                            <ReadingFields readings={form.data.readings} errors={errors} onChange={updateReading} />
                        </ExamDisclosure>
                        <ExamDisclosure primary title="Binocular vision" recorded={sections.binocular}>
                            <p className="clinic-muted">
                                Record the tests performed. A blank field does not indicate a normal result.
                            </p>
                            <BinocularFields
                                vision={form.data.binocular}
                                errors={errors}
                                onChange={(name, value) =>
                                    form.setData('binocular', { ...form.data.binocular, [name]: value })
                                }
                            />
                        </ExamDisclosure>
                        <ExamDisclosure primary title="Ocular health" recorded={sections.ocular}>
                            <p className="clinic-muted">
                                Record findings for each eye. Add the method and clinic-local time when recording an
                                intraocular pressure (IOP) reading, if known.
                            </p>
                            <OcularFields findings={form.data.ocular} errors={errors} onChange={updateOcular} />
                        </ExamDisclosure>
                        <ExamDisclosure primary title="Assessment & plan" recorded={sections.plan}>
                            {notes(planFields)}
                            <div className="clinic-field">
                                <label htmlFor="recallDate">Recommended recall date</label>
                                <input
                                    type="date"
                                    id="recallDate"
                                    name="recallDate"
                                    min="0001-01-01"
                                    max="9999-12-31"
                                    value={form.data.recallDate}
                                    onChange={(event) => form.setData('recallDate', event.target.value)}
                                    aria-invalid={Boolean(errors.recallDate)}
                                    aria-describedby={errors.recallDate ? 'recall-help recall-error' : 'recall-help'}
                                />
                                <p className="clinic-muted" id="recall-help">
                                    This recommendation does not book an appointment.
                                </p>
                                {errors.recallDate && (
                                    <p className="clinic-error" id="recall-error">
                                        {errors.recallDate}
                                    </p>
                                )}
                            </div>
                        </ExamDisclosure>
                    </section>
                    {!hasClinicalEntry && (
                        <p className="clinic-muted" id={reviewHelpId}>
                            Add a clinical note, finding, measurement, or plan to review and finalize. You can save an
                            empty draft, but “Not measured” or “Not examined” alone isn’t enough.
                        </p>
                    )}
                    <div className="clinic-actions exam-form-actions">
                        <button
                            className="clinic-button clinic-secondary"
                            type="submit"
                            disabled={form.processing || Boolean(errors.examVersion)}
                        >
                            {form.processing ? 'Saving…' : 'Save draft'}
                        </button>
                        <button
                            className="clinic-button"
                            type="button"
                            ref={reviewButton}
                            disabled={form.processing || Boolean(errors.examVersion) || !hasClinicalEntry}
                            aria-describedby={!hasClinicalEntry ? reviewHelpId : undefined}
                            onClick={() => {
                                revealField(formRef.current?.querySelector(invalidControl));
                                if (!formRef.current?.reportValidity()) return;
                                setReviewing(true);
                                requestAnimationFrame(() => reviewHeading.current?.focus());
                            }}
                        >
                            Review exam
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
