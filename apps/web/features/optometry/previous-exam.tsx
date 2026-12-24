import { Link } from '@inertiajs/react';
import { eyes, measurementFields, readingDraft, type SavedReading } from './exam-data';
import { ocularDraft, type SavedOcular } from './health-data';

export interface PreviousExam {
    visitId: string;
    visitNumber: number;
    finalizedAt: string;
    readings: SavedReading[] | null;
    pressures: Pick<SavedOcular, 'eye' | 'notExamined' | 'iopHundredths' | 'iopMethod' | 'iopTime'>[] | null;
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

export function PreviousExamPanel({ previous }: { previous: PreviousExam | null }) {
    return (
        <section
            id="previous-exam"
            tabIndex={-1}
            className="clinic-card clinic-stack"
            aria-labelledby="previous-exam-title"
        >
            <h2 id="previous-exam-title">Previous exam</h2>
            {previous ? (
                <>
                    <div>
                        <Link className="exam-link" href={`/visits/${previous.visitId}`}>
                            Open visit #{previous.visitNumber}
                        </Link>
                        <p className="clinic-muted">
                            Finalized{' '}
                            <time dateTime={previous.finalizedAt}>
                                {dateFormat.format(new Date(previous.finalizedAt))}
                            </time>{' '}
                            (UTC)
                        </p>
                    </div>
                    <div className="exam-previous-grid">
                        {eyes.map(({ value: eye, label }) => {
                            const savedReading = previous.readings?.find((reading) => reading.eye === eye);
                            const reading = readingDraft('subjective', eye, savedReading);
                            const pressure = ocularDraft(
                                eye,
                                previous.pressures?.find((finding) => finding.eye === eye),
                            );
                            return (
                                <section className="exam-eye" key={eye} aria-label={`Previous ${label}`}>
                                    <h3>{label}</h3>
                                    <dl className="clinic-details">
                                        {savedReading && !reading.notMeasured ? (
                                            measurementFields
                                                .filter(({ name }) => reading[name])
                                                .map(({ name, label: fieldLabel }) => (
                                                    <div key={name}>
                                                        <dt>{fieldLabel}</dt>
                                                        <dd>{reading[name]}</dd>
                                                    </div>
                                                ))
                                        ) : (
                                            <div>
                                                <dt>Subjective refraction</dt>
                                                <dd>{reading.notMeasured ? 'Not measured' : 'Not recorded'}</dd>
                                            </div>
                                        )}
                                        <div>
                                            <dt>IOP (mmHg)</dt>
                                            <dd>
                                                {pressure.notExamined
                                                    ? 'Eye not examined'
                                                    : pressure.iop || 'Not recorded'}
                                            </dd>
                                            {pressure.iop && (pressure.iopMethod || pressure.iopTime) && (
                                                <dd className="clinic-muted">
                                                    {[
                                                        pressure.iopMethod,
                                                        pressure.iopTime && `${pressure.iopTime} local`,
                                                    ]
                                                        .filter(Boolean)
                                                        .join(' · ')}
                                                </dd>
                                            )}
                                        </div>
                                    </dl>
                                </section>
                            );
                        })}
                    </div>
                    <p className="clinic-muted">
                        Subjective refraction and pressure are shown for comparison only. Nothing is copied into this
                        exam.
                    </p>
                </>
            ) : (
                <p className="clinic-muted">No earlier finalized exam for this patient.</p>
            )}
        </section>
    );
}
