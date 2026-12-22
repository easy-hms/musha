import { Head, Link, usePage } from '@inertiajs/react';
import '../../../platform/clinical-document.css';
import { FittingSummary, type Fitting } from '../../dispensing/fitting';

interface Props {
    visitId: number;
    orderId: number;
    frame: string;
    lens: string;
    fitting: Fitting | null;
    eyes: {
        eye: string;
        sphereHundredths: number | null;
        cylinderHundredths: number | null;
        axis: number | null;
        addHundredths: number | null;
    }[];
}

function power(value: number | null | undefined) {
    return value == null ? '—' : `${value > 0 ? '+' : ''}${(value / 100).toFixed(2)}`;
}

export default function LabOrderPrint({ visitId, orderId, frame, lens, fitting, eyes }: Props) {
    const { name } = usePage<{ name: string }>().props;
    return (
        <main className="clinical-document">
            <Head title={`Lab work order #${orderId}`} />
            <nav className="clinical-document-actions" aria-label="Document actions">
                <Link className="clinic-button clinic-secondary" href={`/visits/${visitId}/lab`}>
                    Back to lab order
                </Link>
                <button type="button" className="clinic-button" onClick={() => window.print()}>
                    Print or save as PDF
                </button>
            </nav>
            <article className="clinical-document-paper">
                <header>
                    <p>{name}</p>
                    <h1>Lab work order #{orderId}</h1>
                </header>
                <dl className="clinical-document-details">
                    <div>
                        <dt>Frame</dt>
                        <dd>{frame}</dd>
                    </div>
                    <div>
                        <dt>Lens package</dt>
                        <dd>{lens}</dd>
                    </div>
                </dl>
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
                            const values = eyes.find((entry) => entry.eye === eye);
                            return (
                                <tr key={eye}>
                                    <th scope="row">{eye === 'right' ? 'OD (right)' : 'OS (left)'}</th>
                                    <td>{power(values?.sphereHundredths)}</td>
                                    <td>{power(values?.cylinderHundredths)}</td>
                                    <td>{values?.axis ?? '—'}</td>
                                    <td>{power(values?.addHundredths)}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
                <FittingSummary fitting={fitting} />
            </article>
        </main>
    );
}
