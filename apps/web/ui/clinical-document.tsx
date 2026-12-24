import { Head, Link, usePage } from '@inertiajs/react';
import { useClinicTime } from './clinic-time';
import './clinical-document.css';

type Eye = {
    eye: string;
    sphereHundredths: number | null;
    cylinderHundredths: number | null;
    axis: number | null;
    addHundredths: number | null;
};
type Props = {
    recordNumber: number;
    visitId: string;
    issuedAt: string;
    issuer: string | null;
    patientName: string;
    birthDate: string;
} & (
    | { kind: 'prescription'; eyes: Eye[] | null; instructions: string | null; superseded: boolean }
    | { kind: 'referral'; recipient: string; urgency: string; reason: string }
);

function power(value: number | null) {
    return value === null ? '—' : `${value > 0 ? '+' : ''}${(value / 100).toFixed(2)}`;
}

export default function ClinicalDocument(props: Props) {
    const clinicTime = useClinicTime();
    const clinicName = usePage<{ name: string }>().props.name;
    const prescription = props.kind === 'prescription';
    const title = prescription ? 'Spectacle prescription' : 'Clinical referral';
    return (
        <main className="clinical-document">
            <Head title={`${title} #${props.recordNumber}`} />
            <nav className="clinical-document-actions" aria-label="Document actions">
                <Link
                    className="clinic-button clinic-secondary"
                    href={`/visits/${props.visitId}${prescription ? '/prescription' : ''}`}
                >
                    Back to {prescription ? 'prescription' : 'visit'}
                </Link>
                <button className="clinic-button" type="button" onClick={() => window.print()}>
                    Print or save as PDF
                </button>
            </nav>
            <article className="clinical-document-paper">
                <header>
                    <p>{clinicName}</p>
                    <h1>{title}</h1>
                    <p>
                        Record #{props.recordNumber} · Issued{' '}
                        <time dateTime={props.issuedAt}>{clinicTime.date(props.issuedAt)}</time>
                    </p>
                </header>
                <dl className="clinical-document-details">
                    <div>
                        <dt>Patient</dt>
                        <dd>{props.patientName}</dd>
                    </div>
                    <div>
                        <dt>Date of birth</dt>
                        <dd>
                            <time dateTime={props.birthDate}>{props.birthDate}</time>
                        </dd>
                    </div>
                </dl>
                {props.kind === 'prescription' ? (
                    <>
                        {props.superseded && (
                            <p>
                                <strong>Superseded — for reference only. Do not dispense.</strong>
                            </p>
                        )}
                        <table>
                            <caption>Optical measurements</caption>
                            <thead>
                                <tr>
                                    <th scope="col">Eye</th>
                                    <th scope="col">Sphere (D)</th>
                                    <th scope="col">Cylinder (D)</th>
                                    <th scope="col">Axis (°)</th>
                                    <th scope="col">ADD (D)</th>
                                </tr>
                            </thead>
                            <tbody>
                                {(['right', 'left'] as const).map((eye) => {
                                    const values = props.eyes?.find((entry) => entry.eye === eye);
                                    return (
                                        <tr key={eye}>
                                            <th scope="row">{eye === 'right' ? 'OD (right)' : 'OS (left)'}</th>
                                            <td>{power(values?.sphereHundredths ?? null)}</td>
                                            <td>{power(values?.cylinderHundredths ?? null)}</td>
                                            <td>{values?.axis ?? '—'}</td>
                                            <td>{power(values?.addHundredths ?? null)}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                        {props.instructions && (
                            <section>
                                <h2>Instructions</h2>
                                <p className="clinical-document-text">{props.instructions}</p>
                            </section>
                        )}
                    </>
                ) : (
                    <>
                        <dl className="clinical-document-details">
                            <div>
                                <dt>Referred to</dt>
                                <dd>{props.recipient}</dd>
                            </div>
                            <div>
                                <dt>Urgency</dt>
                                <dd>{props.urgency === 'urgent' ? 'Urgent' : 'Routine'}</dd>
                            </div>
                        </dl>
                        <section>
                            <h2>Reason for referral</h2>
                            <p className="clinical-document-text">{props.reason}</p>
                        </section>
                    </>
                )}
                <footer>
                    <strong>Issued by</strong>
                    <p>{props.issuer ?? 'Not recorded'}</p>
                </footer>
            </article>
        </main>
    );
}
