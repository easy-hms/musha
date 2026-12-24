import { Link } from '@inertiajs/react';
import { VisitProgress } from './progress';
import './workspace-header.css';

const destinations = [
    { name: 'Examination', path: 'examination' },
    { name: 'Prescription', path: 'prescription' },
    { name: 'Dispensing & billing', path: 'dispensing-billing' },
] as const;

export function VisitWorkspaceHeader({
    visitId,
    visitNumber,
    patientId,
    patientNumber,
    patientName,
    patientBirthDate,
    title,
    current,
    status,
    progress,
    canConsult,
    prescriptionAvailable,
}: {
    visitId: string;
    visitNumber: number;
    patientId: string | null;
    patientNumber: number | null;
    patientName: string;
    patientBirthDate?: string;
    title: string;
    current: (typeof destinations)[number]['path'];
    status?: string;
    progress: string;
    canConsult: boolean;
    prescriptionAvailable: boolean;
}) {
    const root = `/visits/${visitId}`;
    return (
        <header className="visit-workspace-header">
            <nav className="clinic-breadcrumb" aria-label="Breadcrumb">
                <Link href="/visits">Visits</Link>
                <span aria-hidden="true">/</span>
                {canConsult && current !== 'examination' ? (
                    <Link href={root}>Visit #{visitNumber}</Link>
                ) : (
                    <span>Visit #{visitNumber}</span>
                )}
            </nav>
            <div className="clinic-heading clinic-heading-action">
                <div>
                    <h1>{title}</h1>
                    {patientId !== null && (
                        <p>
                            <Link className="visit-workspace-patient" href={`/patients/${patientId}`}>
                                {current === 'examination' ? `Patient #${patientNumber}` : patientName}
                            </Link>
                            {current !== 'examination' && ` · Patient #${patientNumber}`}
                            {patientBirthDate && (
                                <>
                                    {' '}
                                    · Born <time dateTime={patientBirthDate}>{patientBirthDate}</time>
                                </>
                            )}
                        </p>
                    )}
                </div>
                {status && <span className="clinic-badge">{status}</span>}
            </div>
            <VisitProgress
                progress={progress}
                visitId={visitId}
                canConsult={canConsult}
                hasPatient={patientId !== null}
            />
            <nav aria-label="Visit workspace">
                <ul className="visit-workspace-nav">
                    {destinations.map(({ name, path }) => {
                        if (path === 'examination' ? !canConsult : patientId === null) return null;
                        if (path === 'prescription' && !canConsult) return null;
                        return (
                            <li key={path}>
                                {path === 'prescription' && !prescriptionAvailable ? (
                                    <span className="visit-workspace-pending">
                                        {name} <small>After exam finalization</small>
                                    </span>
                                ) : (
                                    <Link
                                        href={path === 'examination' ? root : `${root}/${path}`}
                                        aria-current={current === path ? 'page' : undefined}
                                    >
                                        {name}
                                    </Link>
                                )}
                            </li>
                        );
                    })}
                </ul>
            </nav>
        </header>
    );
}
