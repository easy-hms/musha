import { Form, Head } from '@inertiajs/react';
import { ClinicShell, focusFormError } from '../../ui/clinic-shell';
import { Empty } from '../../ui/empty';
import { ExamWorkspace, FinalizedExam } from '../optometry/exam-workspace';
import type { Exam } from '../optometry/exam-data';
import { ClinicalFollowUp, type FollowUp } from '../optometry/follow-up';
import { PreviousExamPanel, type PreviousExam } from '../optometry/previous-exam';
import { VisitWorkspaceHeader } from './workspace-header';

interface Props {
    progress: string;
    visit: { id: string; number: number; stage: string; version: number };
    patient: { id: string; number: number; firstName: string; lastName: string; birthDate: string } | null;
    exam: Exam;
    previousExam: PreviousExam | null;
    canEditExam: boolean;
    canComplete: boolean;
    followUp: FollowUp | null;
}

export default function Visit({
    visit,
    patient,
    exam,
    previousExam,
    canEditExam,
    canComplete,
    followUp,
    progress,
}: Props) {
    const name = patient ? `${patient.firstName} ${patient.lastName}` : 'Patient not linked';
    const completed = visit.stage === 'consultation_completed';
    const examStatus = exam.finalizedAt ? 'Finalized' : exam.version > 1 ? 'Draft saved' : 'Not started';

    return (
        <ClinicShell active="visits">
            <Head title={`Visit #${visit.number}`} />
            <VisitWorkspaceHeader
                progress={progress}
                visitId={visit.id}
                visitNumber={visit.number}
                patientId={patient?.id ?? null}
                patientNumber={patient?.number ?? null}
                patientName={name}
                patientBirthDate={patient?.birthDate}
                title={name}
                current="examination"
                status={completed ? 'Consultation complete' : 'Consultation in progress'}
                canConsult
                prescriptionAvailable={Boolean(exam.finalizedAt)}
            />
            <div className={previousExam ? 'clinic-workspace visit-exam-layout' : undefined}>
                <section className="clinic-card" aria-labelledby="exam-title">
                    <header className="clinic-heading clinic-heading-action">
                        <div>
                            <h2 id="exam-title">Optometry examination</h2>
                            <p>
                                {completed && exam.finalizedAt
                                    ? 'Open a section to review the signed findings and measurements.'
                                    : 'Record the history, measurements, eye health, assessment and plan for this visit.'}
                            </p>
                            {previousExam && (
                                <a href="#previous-exam" className="exam-link">
                                    Compare with previous exam
                                </a>
                            )}
                        </div>
                        <span className="clinic-badge">{examStatus}</span>
                    </header>
                    <div className="clinic-stack">
                        {canEditExam ? (
                            <ExamWorkspace key={visit.id} visitId={visit.id} exam={exam} />
                        ) : exam.finalizedAt ? (
                            <FinalizedExam exam={exam} collapsible={completed} />
                        ) : (
                            <Empty title="No editable exam" description="This visit does not have an editable exam." />
                        )}
                        {canComplete && (
                            <Form
                                id="complete-form"
                                action={`/visits/${visit.id}/complete-consultation`}
                                method="post"
                                className="clinic-stack exam-form-actions"
                                onError={() => focusFormError('complete-form')}
                            >
                                {({ errors, processing }) => (
                                    <>
                                        <input type="hidden" name="version" value={visit.version} />
                                        {errors.version && (
                                            <p className="clinic-error" tabIndex={-1} data-form-error>
                                                {errors.version}
                                            </p>
                                        )}
                                        <div className="clinic-actions">
                                            <button type="submit" className="clinic-button" disabled={processing}>
                                                {processing ? 'Completing…' : 'Complete consultation'}
                                            </button>
                                        </div>
                                    </>
                                )}
                            </Form>
                        )}
                        {followUp && <ClinicalFollowUp key={visit.id} visitId={visit.id} followUp={followUp} />}
                    </div>
                </section>
                {previousExam && <PreviousExamPanel previous={previousExam} />}
            </div>
        </ClinicShell>
    );
}
