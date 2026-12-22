import { Link } from '@inertiajs/react';
import './progress.css';

const steps = ['Consultation', 'Dispensing & billing', 'Lab fulfillment', 'Handover'];
const states: Record<string, { stage: number; status: string; next: string; path?: string }> = {
    consultation: {
        stage: 0,
        status: 'Consultation in progress',
        next: 'Clinician: finalize the exam and complete the consultation.',
        path: '',
    },
    consultation_done: {
        stage: 0,
        status: 'Consultation complete',
        next: 'Settle any consultation charges. Start a quote only if the patient is ordering eyewear.',
        path: '/dispensing-billing',
    },
    dispensing: {
        stage: 1,
        status: 'Dispensing & billing',
        next: 'Dispensing and billing: confirm the quote and settle the invoice if ordering eyewear.',
        path: '/dispensing-billing',
    },
    payment_due: {
        stage: 1,
        status: 'Payment due',
        next: 'Billing: settle the outstanding invoice before the order can go into the lab queue.',
        path: '/dispensing-billing',
    },
    lab: {
        stage: 2,
        status: 'Ready for lab submission',
        next: 'Dispensing: review and add the paid order to the local lab queue.',
        path: '/lab',
    },
    handover: {
        stage: 3,
        status: 'Awaiting handover',
        next: 'Dispensing: record collection or delivery once the patient has received the order.',
        path: '/lab',
    },
    lab_fulfillment: {
        stage: 2,
        status: 'Lab fulfillment in progress',
        next: 'Dispensing: track the manual lab order through receiving and quality check.',
        path: '/lab',
    },
    lab_recovery: {
        stage: 2,
        status: 'Lab cancelled · billing follow-up',
        next: 'Billing: record any cash refund. Then cancel dispensing to credit the charge and release the frame.',
        path: '/dispensing-billing',
    },
    complete: { stage: 3, status: 'Handed over', next: 'The eyewear handover has been recorded.' },
    cancelled: {
        stage: 1,
        status: 'Dispensing cancelled',
        next: 'Review the remaining balance or start a replacement quote in dispensing and billing.',
        path: '/dispensing-billing',
    },
};

export function progressLabel(progress?: string) {
    return progress ? states[progress]?.status : undefined;
}

export function VisitProgress({
    progress,
    visitId,
    canConsult,
    hasPatient = true,
}: {
    progress: string;
    visitId: number;
    canConsult: boolean;
    hasPatient?: boolean;
}) {
    const state = states[progress];
    if (!state) return null;
    const canOpen = state.path !== undefined && (state.path === '' ? canConsult : hasPatient);
    return (
        <section className="visit-progress" aria-label="Visit progress">
            <ol className="visit-progress-steps">
                {steps.map((step, index) => {
                    const current = index === state.stage;
                    const done =
                        index < state.stage ||
                        (current && (progress === 'complete' || progress === 'consultation_done'));
                    return (
                        <li key={step} aria-current={current ? 'step' : undefined} data-done={done}>
                            <span className="visit-progress-number" aria-hidden="true">
                                {done ? '✓' : index + 1}
                            </span>
                            {step}
                            {done && <span className="sr-only"> completed</span>}
                        </li>
                    );
                })}
            </ol>
            <p className="visit-progress-next">
                <strong>{state.status}.</strong> {state.next}{' '}
                {canOpen && (
                    <Link href={`/visits/${visitId}${state.path}`}>
                        {state.path === '/dispensing-billing'
                            ? 'Open dispensing & billing'
                            : state.path === '/lab'
                              ? 'Open lab order'
                              : 'Open examination'}
                    </Link>
                )}
            </p>
        </section>
    );
}
