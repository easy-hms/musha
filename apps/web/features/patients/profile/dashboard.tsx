import { Link } from '@inertiajs/react';
import { Empty, type EmptyIcon } from '../../../ui/empty';
import './dashboard.css';

export interface PatientIdentity {
    id: string;
    number: number;
    firstName: string;
    lastName: string;
    birthDate: string;
    archivedAt?: string | null;
    mergedIntoId?: string | null;
}

export interface ActivityEntry {
    id: string;
    number?: number;
    startsAt: string | null;
    status: string;
    visitId?: string;
    visitNumber?: number;
    replacesId?: string;
}

export interface DemographicsChange {
    version: number;
    actor: string;
    fields: string;
    createdAt: string;
}

const clinicTime = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
});

export function ActivityTime({ value }: { value: string | null }) {
    return value ? <time dateTime={value}>{clinicTime.format(new Date(`${value}Z`))}</time> : 'Date not recorded';
}

export const activityStatuses: Record<string, string> = {
    scheduled: 'Scheduled',
    cancelled: 'Cancelled',
    checked_in: 'Checked in',
    no_show: 'No-show',
    rescheduled: 'Rescheduled',
    consulting: 'In consultation',
    consultation_completed: 'Completed',
};

export function PatientBreadcrumb({ patient, current }: { patient: PatientIdentity; current?: string }) {
    const label = `Patient #${patient.number}`;
    return (
        <nav className="clinic-breadcrumb" aria-label="Breadcrumb">
            <Link href="/patients">Patients</Link>
            <span aria-hidden="true">/</span>
            {current ? (
                <>
                    <Link href={`/patients/${patient.id}`}>{label}</Link>
                    <span aria-hidden="true">/</span>
                    <span aria-current="page">{current}</span>
                </>
            ) : (
                <span aria-current="page">{label}</span>
            )}
        </nav>
    );
}

export function ActivityPreview({
    id,
    title,
    rows,
    emptyMessage,
    emptyDescription,
    emptyIcon,
    emptyActionHref,
    href,
    linkLabel,
    canViewVisit = false,
}: {
    id: string;
    title: string;
    rows: ActivityEntry[] | null;
    emptyMessage: string;
    emptyDescription: string;
    emptyIcon: EmptyIcon;
    emptyActionHref?: string;
    href: string;
    linkLabel: string;
    canViewVisit?: boolean;
}) {
    const actionHref = rows?.length ? href : emptyActionHref;
    const actionLabel = rows?.length ? linkLabel : 'Schedule appointment';
    return (
        <section className="clinic-card patient-activity-preview" aria-labelledby={id}>
            <h2 id={id}>{title}</h2>
            {rows?.length ? (
                <ul className="clinic-list">
                    {rows.map((row) => (
                        <li key={row.id}>
                            <div>
                                {canViewVisit ? (
                                    <Link className="patient-text-link" href={`/visits/${row.id}`}>
                                        Visit #{row.number}
                                    </Link>
                                ) : null}
                                <div>
                                    <ActivityTime value={row.startsAt} />
                                </div>
                            </div>
                            <span className="clinic-badge">{activityStatuses[row.status] ?? row.status}</span>
                        </li>
                    ))}
                </ul>
            ) : (
                <Empty title={emptyMessage} description={emptyDescription} icon={emptyIcon} />
            )}
            {actionHref && (
                <footer>
                    <Link className="clinic-button clinic-secondary" href={actionHref}>
                        {actionLabel}
                    </Link>
                </footer>
            )}
        </section>
    );
}

export function DemographicsHistory({ changes }: { changes: DemographicsChange[] | null }) {
    return (
        <section className="clinic-card" aria-labelledby="changes-title">
            <details>
                <summary id="changes-title">Recent demographic changes</summary>
                {changes?.length ? (
                    <ul className="clinic-list">
                        {changes.map((change) => (
                            <li key={change.version}>
                                <div>
                                    <strong>{change.fields}</strong>
                                    <p className="clinic-muted">Updated by {change.actor}</p>
                                </div>
                                <time dateTime={change.createdAt}>
                                    {clinicTime.format(new Date(change.createdAt))} UTC
                                </time>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <Empty title="No demographic changes recorded" icon="history" />
                )}
            </details>
        </section>
    );
}
