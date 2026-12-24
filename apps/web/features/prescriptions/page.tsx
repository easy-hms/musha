import { Form, Head, Link, useForm } from '@inertiajs/react';
import { useRef, useState } from 'react';
import { ClinicShell } from '../../ui/clinic-shell';
import { VisitWorkspaceHeader } from '../visits/workspace-header';
import { useClinicTime } from '../../ui/clinic-time';
import './prescription.css';

type Eye = 'right' | 'left';
const eyes = [
    { value: 'right', label: 'Right eye (OD)' },
    { value: 'left', label: 'Left eye (OS)' },
] as const;
const fields = [
    { name: 'sphere', label: 'Sphere (D)' },
    { name: 'cylinder', label: 'Cylinder (D)' },
    { name: 'axis', label: 'Axis (°)' },
    { name: 'add', label: 'ADD (D)' },
] as const;
type Field = (typeof fields)[number]['name'];

interface EyeValues {
    eye: Eye;
    sphereHundredths: number | null;
    cylinderHundredths: number | null;
    axis: number | null;
    addHundredths: number | null;
}

interface Prescription {
    id: string;
    number: number;
    instructions: string | null;
    version: number;
    issuedAt: string | null;
    issuedBy: string | null;
    supersedesId: string | null;
    supersedesNumber: number | null;
    revisionReason: string | null;
    revisionKind: 'replace' | 'reissue' | null;
}

interface Props {
    progress: string;
    visitId: string;
    visitNumber: number;
    patient: { id: string; number: number; firstName: string; lastName: string; birthDate: string };
    prescription: Prescription | null;
    eyes: EyeValues[] | null;
    history: (Prescription & { eyes: EyeValues[] | null })[] | null;
}

type Draft = Record<Eye, Record<Field, string>> & {
    instructions: string;
    version: number;
    intent: 'draft' | 'issue' | 'replace';
    supersedesId: string | null;
    revisionReason: string;
};

function decimal(value?: number | null) {
    return value == null ? '' : `${value > 0 ? '+' : ''}${(value / 100).toFixed(2)}`;
}

function draft(prescription: Props['prescription'], values: Props['eyes']): Draft {
    function eye(side: Eye) {
        const saved = values?.find((value) => value.eye === side);
        return {
            sphere: decimal(saved?.sphereHundredths),
            cylinder: decimal(saved?.cylinderHundredths),
            axis: saved?.axis == null ? '' : String(saved.axis),
            add: decimal(saved?.addHundredths),
        };
    }
    return {
        right: eye('right'),
        left: eye('left'),
        instructions: prescription?.instructions ?? '',
        version: prescription?.version ?? 0,
        intent: 'draft',
        supersedesId: null,
        revisionReason: '',
    };
}

export default function PrescriptionPage({
    visitId,
    visitNumber,
    patient,
    prescription,
    eyes: savedEyes,
    history,
    progress,
}: Props) {
    const clinicTime = useClinicTime();
    const path = `/visits/${visitId}/prescription`;
    const finalized = Boolean(prescription?.issuedAt);
    const [replacementOf, setReplacementOf] = useState<string | null>(null);
    const replacing = Boolean(prescription?.issuedAt && replacementOf === prescription.id);
    const previous = history?.find((record) => record.id === prescription?.supersedesId);
    const currentValues = draft(prescription, savedEyes);
    const previousValues = previous ? draft(previous, previous.eyes) : undefined;
    const replacement = useRef<HTMLElement>(null);
    return (
        <ClinicShell active="visits">
            <Head title="Spectacle prescription" />
            <VisitWorkspaceHeader
                progress={progress}
                visitId={visitId}
                visitNumber={visitNumber}
                patientId={patient.id}
                patientNumber={patient.number}
                patientName={`${patient.firstName} ${patient.lastName}`}
                title="Spectacle prescription"
                current="prescription"
                status={finalized ? 'Issued' : 'Draft · not issued'}
                canConsult
                prescriptionAvailable
            />
            <div className="clinic-stack">
                <div className="rx-layout">
                    {prescription?.issuedAt ? (
                        <>
                            <section className="rx-document clinic-card" aria-labelledby="rx-issued-title">
                                <header className="rx-document-header">
                                    <p>Optical chart · Current issue</p>
                                    <h2 id="rx-issued-title">Issued prescription #{prescription.number}</h2>
                                </header>
                                <div className="rx-document-body clinic-stack">
                                    <PrescriptionValues values={currentValues} previous={previousValues} />
                                    {previous && <RevisionDetails record={prescription} />}
                                </div>
                                <footer className="rx-document-signature">
                                    <div>
                                        <p className="clinic-muted">Issued by</p>
                                        <strong>{prescription.issuedBy}</strong>
                                    </div>
                                    <div>
                                        <p className="clinic-muted">Issued on</p>
                                        <time dateTime={prescription.issuedAt}>
                                            {clinicTime.dateTime(prescription.issuedAt)}
                                        </time>
                                    </div>
                                </footer>
                            </section>
                            <aside className="clinic-card clinic-stack" aria-labelledby="rx-actions-title">
                                <div>
                                    <h2 id="rx-actions-title">Prescription actions</h2>
                                    <p className="clinic-muted">
                                        This issue is read-only. A replacement or reissue creates a separate record.
                                    </p>
                                </div>
                                <p className="clinic-muted">
                                    Patient born <time dateTime={patient.birthDate}>{patient.birthDate}</time>
                                </p>
                                <Link
                                    className="clinic-button clinic-secondary"
                                    href={`/visits/${visitId}/prescription/${prescription.id}/print`}
                                >
                                    Open print-ready prescription
                                </Link>
                                {!replacing && (
                                    <div className="clinic-stack">
                                        <div className="clinic-actions">
                                            <button
                                                type="button"
                                                className="clinic-button clinic-secondary"
                                                onClick={() => {
                                                    setReplacementOf(prescription.id);
                                                    requestAnimationFrame(() => replacement.current?.focus());
                                                }}
                                            >
                                                Replace prescription
                                            </button>
                                        </div>
                                        <details className="rx-disclosure">
                                            <summary>Reissue unchanged copy</summary>
                                            <Form
                                                action={path}
                                                method="post"
                                                aria-label="Reissue unchanged prescription"
                                                resetOnSuccess={['revisionReason']}
                                            >
                                                {({ errors, processing }) => (
                                                    <div className="clinic-stack">
                                                        <input type="hidden" name="intent" value="reissue" />
                                                        <input
                                                            type="hidden"
                                                            name="version"
                                                            value={prescription.version}
                                                        />
                                                        <input
                                                            type="hidden"
                                                            name="supersedesId"
                                                            value={prescription.id}
                                                        />
                                                        <label className="clinic-field">
                                                            Reason for reissue (required)
                                                            <textarea
                                                                name="revisionReason"
                                                                required
                                                                maxLength={1000}
                                                                aria-invalid={Boolean(errors.revisionReason)}
                                                            />
                                                        </label>
                                                        {(errors.version || errors.revisionReason) && (
                                                            <p className="clinic-error" role="alert">
                                                                {errors.version || errors.revisionReason}
                                                            </p>
                                                        )}
                                                        <button
                                                            type="submit"
                                                            className="clinic-button clinic-secondary"
                                                            disabled={processing}
                                                        >
                                                            Issue unchanged copy
                                                        </button>
                                                    </div>
                                                )}
                                            </Form>
                                        </details>
                                    </div>
                                )}
                            </aside>
                            {replacing && (
                                <section
                                    ref={replacement}
                                    tabIndex={-1}
                                    aria-label="Replacement draft"
                                    className="clinic-card clinic-stack rx-wide"
                                >
                                    <PrescriptionEditor
                                        key={`replacement-${prescription.id}`}
                                        path={path}
                                        initial={{ ...currentValues, supersedesId: prescription.id }}
                                        replacesNumber={prescription.number}
                                        onCancel={() => setReplacementOf(null)}
                                    />
                                </section>
                            )}
                        </>
                    ) : (
                        <>
                            <section className="clinic-card clinic-stack">
                                <PrescriptionEditor key={visitId} path={path} initial={currentValues} />
                            </section>
                            <aside className="clinic-card clinic-stack" aria-labelledby="rx-draft-title">
                                <h2 id="rx-draft-title">Before issuing</h2>
                                <p>Confirm the patient and review both eyes before signing the prescription.</p>
                                <p className="clinic-muted">
                                    Patient born <time dateTime={patient.birthDate}>{patient.birthDate}</time>
                                </p>
                                <Link className="visit-workspace-patient" href={`/visits/${visitId}`}>
                                    Open the finalized exam
                                </Link>
                            </aside>
                        </>
                    )}
                </div>
                {!!history?.length && (
                    <section className="clinic-card clinic-stack" aria-labelledby="rx-history-title">
                        <h2 id="rx-history-title">Prescription history</h2>
                        {history.map((record) => {
                            const original = history.find(({ id }) => id === record.supersedesId);
                            return (
                                <details key={record.id} className="rx-disclosure">
                                    <summary>Prescription #{record.number} · Superseded</summary>
                                    <p>
                                        Issued by {record.issuedBy} ·{' '}
                                        {record.issuedAt && (
                                            <time dateTime={record.issuedAt}>
                                                {clinicTime.dateTime(record.issuedAt)}
                                            </time>
                                        )}
                                    </p>
                                    {original && <RevisionDetails record={record} />}
                                    <PrescriptionValues
                                        values={draft(record, record.eyes)}
                                        previous={original ? draft(original, original.eyes) : undefined}
                                    />
                                </details>
                            );
                        })}
                    </section>
                )}
            </div>
        </ClinicShell>
    );
}

function RevisionDetails({ record }: { record: Prescription }) {
    return (
        <p className="rx-revision-note">
            {record.revisionKind === 'reissue' ? 'Reissued unchanged from' : 'Replaces'} prescription #
            {record.supersedesNumber}. Reason: {record.revisionReason}
        </p>
    );
}

function PrescriptionEditor({
    path,
    initial,
    replacesNumber,
    onCancel,
}: {
    path: string;
    initial: Draft;
    replacesNumber?: number;
    onCancel?: () => void;
}) {
    const form = useForm<Draft>(initial);
    const [reviewing, setReviewing] = useState(false);
    const heading = useRef<HTMLHeadingElement>(null);
    const editForm = useRef<HTMLFormElement>(null);
    const errors = form.errors as Record<string, string | undefined>;
    const replacing = initial.supersedesId !== null;
    const general = errors.version || errors.review || errors.intent || errors.revisionReason;

    function submit(intent: Draft['intent']) {
        form.transform((values) => ({ ...values, intent }));
        form.post(path, {
            preserveScroll: true,
            onSuccess(page) {
                if (!replacing) {
                    const { prescription, eyes: saved } = page.props as unknown as Props;
                    const updated = draft(prescription, saved);
                    form.setData(updated);
                    form.setDefaults(updated);
                }
            },
            onError() {
                setReviewing(false);
                requestAnimationFrame(() =>
                    editForm.current?.querySelector<HTMLElement>('[role="alert"], [aria-invalid="true"]')?.focus(),
                );
            },
        });
    }

    if (reviewing)
        return (
            <>
                <h2 tabIndex={-1} ref={heading}>
                    Review before issuing
                </h2>
                <p className="clinic-muted">
                    Confirm the patient, eye and values. Issuing locks this prescription; it does not change the source
                    exam.
                </p>
                <PrescriptionValues values={form.data} previous={replacing ? initial : undefined} />
                {replacing && <p>Replacement reason: {form.data.revisionReason}</p>}
                <div className="clinic-actions">
                    <button
                        className="clinic-button clinic-secondary"
                        type="button"
                        disabled={form.processing}
                        onClick={() => {
                            setReviewing(false);
                            requestAnimationFrame(() => editForm.current?.querySelector<HTMLElement>('input')?.focus());
                        }}
                    >
                        Back to editing
                    </button>
                    <button
                        className="clinic-button"
                        type="button"
                        disabled={form.processing}
                        onClick={() => submit(replacing ? 'replace' : 'issue')}
                    >
                        {replacing ? 'Issue replacement' : 'Issue prescription'}
                    </button>
                </div>
            </>
        );

    return (
        <form
            ref={editForm}
            method="post"
            action={path}
            className="clinic-stack"
            onSubmit={(event) => {
                event.preventDefault();
                if (!replacing && !form.processing && !errors.version) submit('draft');
            }}
        >
            <h2>{replacing ? `Replace prescription #${replacesNumber}` : 'Prescription draft'}</h2>
            <p className="clinic-muted">
                {replacing
                    ? 'Start from the current issued prescription. It remains in history, along with any orders already linked to it.'
                    : 'The initial draft uses only finalized subjective refraction. Missing values stay blank. Enter zero explicitly when intended.'}
            </p>
            {general && (
                <p className="clinic-error" role="alert" tabIndex={-1}>
                    {general}{' '}
                    {errors.version && (
                        <Link href={path} className="underline">
                            Reload record
                        </Link>
                    )}
                </p>
            )}
            <div className="clinic-workspace">
                {eyes.map(({ value: eye, label }) => (
                    <fieldset className="clinic-card clinic-stack" key={eye}>
                        <legend>{label}</legend>
                        {fields.map(({ name, label: fieldLabel }) => {
                            const id = `${eye}-${name}`;
                            const error = errors[`${eye}.${name}`];
                            return (
                                <div key={name} className="clinic-field">
                                    <label htmlFor={id}>{fieldLabel}</label>
                                    <input
                                        id={id}
                                        type={name === 'axis' ? 'number' : 'text'}
                                        inputMode={name === 'axis' ? 'numeric' : 'decimal'}
                                        min={name === 'axis' ? 0 : undefined}
                                        max={name === 'axis' ? 180 : undefined}
                                        maxLength={7}
                                        value={form.data[eye][name]}
                                        onChange={(event) =>
                                            form.setData(eye, { ...form.data[eye], [name]: event.target.value })
                                        }
                                        aria-invalid={Boolean(error)}
                                        aria-describedby={error ? `${id}-error` : undefined}
                                    />
                                    {error && (
                                        <p className="clinic-error" id={`${id}-error`}>
                                            {error}
                                        </p>
                                    )}
                                </div>
                            );
                        })}
                    </fieldset>
                ))}
            </div>
            <div className="clinic-field">
                <label htmlFor="rx-instructions">Instructions (optional)</label>
                <textarea
                    id="rx-instructions"
                    maxLength={2000}
                    rows={3}
                    value={form.data.instructions}
                    onChange={(event) => form.setData('instructions', event.target.value)}
                    aria-invalid={Boolean(errors.instructions)}
                    aria-describedby={errors.instructions ? 'rx-instructions-error' : undefined}
                />
                {errors.instructions && (
                    <p className="clinic-error" id="rx-instructions-error">
                        {errors.instructions}
                    </p>
                )}
            </div>
            {replacing && (
                <label className="clinic-field">
                    Reason for replacement (required)
                    <textarea
                        name="revisionReason"
                        required
                        maxLength={1000}
                        value={form.data.revisionReason}
                        aria-invalid={Boolean(errors.revisionReason)}
                        onChange={(event) => form.setData('revisionReason', event.target.value)}
                    />
                </label>
            )}
            <div className="clinic-actions">
                {replacing ? (
                    <button className="clinic-button clinic-secondary" type="button" onClick={onCancel}>
                        Cancel replacement
                    </button>
                ) : (
                    <button
                        className="clinic-button clinic-secondary"
                        type="submit"
                        disabled={form.processing || Boolean(errors.version)}
                    >
                        Save draft
                    </button>
                )}
                <button
                    className="clinic-button"
                    type="button"
                    disabled={form.processing || Boolean(errors.version)}
                    onClick={() => {
                        if (!editForm.current?.reportValidity()) return;
                        setReviewing(true);
                        requestAnimationFrame(() => heading.current?.focus());
                    }}
                >
                    Review prescription
                </button>
            </div>
        </form>
    );
}

function PrescriptionValues({ values, previous }: { values: Draft; previous?: Draft }) {
    const instructionsChanged = previous && previous.instructions.trim() !== values.instructions.trim();
    return (
        <div className="clinic-stack">
            <div className="rx-matrix-frame">
                <table className="rx-matrix">
                    <caption className="sr-only">Optical values by eye</caption>
                    <thead>
                        <tr>
                            <th scope="col">Measurement</th>
                            <th scope="col">
                                <strong>OD</strong>
                                <span>Right eye</span>
                            </th>
                            <th scope="col">
                                <strong>OS</strong>
                                <span>Left eye</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {fields.map(({ name, label }) => (
                            <tr key={name}>
                                <th scope="row">{label}</th>
                                {eyes.map(({ value: eye }) => {
                                    const value = values[eye][name].trim();
                                    const before = previous?.[eye][name].trim();
                                    const changed = before !== undefined && value !== before;
                                    return (
                                        <td key={eye} data-changed={changed}>
                                            <span className={value ? 'rx-reading' : 'clinic-muted'}>
                                                {value || 'Not recorded'}
                                            </span>
                                            {changed && (
                                                <span className="rx-previous">Was {before || 'not recorded'}</span>
                                            )}
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {(values.instructions || instructionsChanged) && (
                <dl className="rx-instructions">
                    <dt>Instructions</dt>
                    <dd>{values.instructions || 'Not recorded'}</dd>
                    {instructionsChanged && (
                        <dd className="rx-previous">
                            Previous instructions: {previous.instructions || 'not recorded'}
                        </dd>
                    )}
                </dl>
            )}
        </div>
    );
}
