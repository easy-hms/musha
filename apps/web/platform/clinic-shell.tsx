import { Form, Link, usePage } from '@inertiajs/react';
import { useId, type ReactNode } from 'react';

const links = {
    patients: {
        title: 'Patients',
        path: '/patients',
        icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm3-3.9a4 4 0 0 1 0 7.8',
    },
    appointments: {
        title: 'Appointments',
        path: '/appointments',
        icon: 'M8 3v4m8-4v4M4 10h16M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
    },
    visits: {
        title: 'Visits',
        path: '/visits',
        icon: 'M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M8 11h8m-8 4h5M9 3h6v4H9z',
    },
    lab: {
        title: 'Lab queue',
        path: '/lab',
        icon: 'M3 13l3-7h12l3 7v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Zm0 0h5l2 3h4l2-3h5',
    },
    staff: {
        title: 'Staff accounts',
        path: '/administration/staff',
        icon: 'M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
    },
    catalog: {
        title: 'Dispensing catalog',
        path: '/administration/catalog',
        icon: 'M3 7h18v14H3zM7 7V3h10v4m-9 5h8m-8 4h8',
    },
};

type Destination = keyof typeof links;

const groups: { title: string; destinations: Destination[] }[] = [
    { title: 'Patient care', destinations: ['patients', 'appointments', 'visits'] },
    { title: 'Operations', destinations: ['lab'] },
];

const roles: Record<string, string> = { staff: 'Clinic staff', clinician: 'Clinician', admin: 'Administrator' };

function SidebarIcon({ path }: { path: string }) {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
        >
            <path d={path} />
        </svg>
    );
}

export function Brand() {
    const { clinicName } = usePage<{ clinicName?: string }>().props;
    return (
        <div className="clinic-brand">
            <span className="clinic-mark" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                    <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" />
                    <circle cx="12" cy="12" r="2.6" />
                </svg>
            </span>
            <span>
                <strong>{clinicName ?? 'Easy HMS'}</strong>
                <small>Optometry clinic</small>
            </span>
        </div>
    );
}

export function ClinicShell({ active, children }: { active: Destination; children: ReactNode }) {
    const { props, flash, url } = usePage<{ staffName?: string; staffRole?: string }>();
    const accountId = useId();
    const notice = typeof flash.notice === 'string' ? flash.notice : '';
    const path = url.split(/[?#]/, 1)[0];
    const initials = props.staffName
        ?.trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part.match(/^\p{L}\p{M}*/u)?.[0] ?? '')
        .join('')
        .toLocaleUpperCase();
    const staffIdentity = (
        <span className="clinic-staff-identity">
            <span className="clinic-staff-avatar" aria-hidden="true">
                {initials || '–'}
            </span>
            <span className="clinic-staff-details">
                <strong>{props.staffName}</strong>
                <small className="clinic-muted">{roles[props.staffRole ?? ''] ?? 'Clinic staff'}</small>
            </span>
        </span>
    );

    return (
        <div className="clinic-shell">
            <a className="clinic-skip" href="#main-content">
                Skip to main content
            </a>
            <aside className="clinic-sidebar">
                <Link className="clinic-brand-link" href="/visits">
                    <Brand />
                </Link>
                <nav aria-label="Clinic">
                    {(props.staffRole === 'admin'
                        ? [...groups, { title: 'Administration', destinations: ['staff', 'catalog'] as Destination[] }]
                        : groups
                    ).map((group) => (
                        <div className="clinic-nav-group" key={group.title}>
                            <p className="clinic-nav-label">{group.title}</p>
                            <ul>
                                {group.destinations.map((destination) => {
                                    const link = links[destination];
                                    return (
                                        <li key={destination}>
                                            <Link
                                                href={link.path}
                                                aria-current={
                                                    destination === active
                                                        ? path === link.path
                                                            ? 'page'
                                                            : 'location'
                                                        : undefined
                                                }
                                            >
                                                <SidebarIcon path={link.icon} />
                                                {link.title}
                                            </Link>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    ))}
                </nav>
                <div className="clinic-sidebar-actions">
                    <p className="clinic-nav-label">Quick actions</p>
                    <Link
                        className="clinic-button clinic-secondary clinic-sidebar-action"
                        href="/patients/new"
                        aria-current={path === '/patients/new' ? 'page' : undefined}
                    >
                        <SidebarIcon path="M12 5v14M5 12h14" /> Register patient
                    </Link>
                </div>
                <div className="clinic-staff">
                    <button
                        type="button"
                        className="clinic-staff-trigger"
                        popoverTarget={accountId}
                        aria-label={`${props.staffName ?? 'Staff'} account options`}
                    >
                        {staffIdentity}
                        <SidebarIcon path="m8 9 4-4 4 4m-8 6 4 4 4-4" />
                    </button>
                    <div
                        id={accountId}
                        className="clinic-staff-popover"
                        popover="auto"
                        role="group"
                        aria-label="Staff account"
                    >
                        <header>{staffIdentity}</header>
                        <Form action="/logout" method="post">
                            {({ processing }) => (
                                <button className="clinic-staff-sign-out" type="submit" disabled={processing}>
                                    <SidebarIcon path="M10 17l5-5-5-5m5 5H3m11-9h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5" />
                                    Sign out
                                </button>
                            )}
                        </Form>
                    </div>
                </div>
            </aside>
            <main className="clinic-main" id="main-content" tabIndex={-1}>
                <div role="status" className={notice ? 'clinic-notice' : undefined}>
                    {notice}
                </div>
                {children}
            </main>
        </div>
    );
}

export function focusFormError(formId: string) {
    requestAnimationFrame(() => {
        const form = document.getElementById(formId);
        const control = form?.querySelector<HTMLElement>('[aria-invalid="true"], [data-form-error]');
        control?.focus();
    });
}
