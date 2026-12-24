import { Link, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuFormItem,
    DropdownMenuGroup,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from './dropdown-menu';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarProvider,
    SidebarTrigger,
    useSidebar,
} from './sidebar';

const links = {
    overview: {
        title: 'Overview',
        path: '/dashboard',
        icon: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    },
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
    cash: {
        title: 'Cash reconciliation',
        path: '/administration/cash-reconciliation',
        icon: 'M3 6h18v12H3zM6 12h.01M18 12h.01M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
    },
};

type Destination = keyof typeof links;

const groups: { title: string; destinations: Destination[] }[] = [
    { title: 'Clinic', destinations: ['overview'] },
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
            <span data-sidebar-label="">
                <strong>{clinicName ?? 'Easy HMS Local'}</strong>
                <small>Optometry clinic</small>
            </span>
        </div>
    );
}

function ClinicSidebar({ active }: { active: Destination }) {
    const { props, url } = usePage<{ staffName?: string; staffRole?: string }>();
    const { closeMobile, desktop } = useSidebar();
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
            <span className="clinic-staff-avatar text-sm" aria-hidden="true">
                {initials || '–'}
            </span>
            <span className="clinic-staff-details">
                <strong className="text-sm font-medium">{props.staffName}</strong>
                <small className="clinic-muted text-xs">{roles[props.staffRole ?? ''] ?? 'Clinic staff'}</small>
            </span>
        </span>
    );

    return (
        <Sidebar>
            <SidebarHeader>
                <Link className="clinic-brand-link" href="/dashboard" onStart={closeMobile} aria-label="Clinic home">
                    <Brand />
                </Link>
            </SidebarHeader>
            <SidebarContent aria-label="Clinic">
                {(props.staffRole === 'admin'
                    ? [
                          ...groups,
                          { title: 'Administration', destinations: ['staff', 'catalog', 'cash'] as Destination[] },
                      ]
                    : groups
                ).map((group) => (
                    <SidebarGroup key={group.title}>
                        <SidebarGroupLabel>{group.title}</SidebarGroupLabel>
                        <SidebarMenu>
                            {group.destinations.map((destination) => {
                                const link = links[destination];
                                const current = destination === active && path !== '/patients/new';
                                return (
                                    <SidebarMenuItem key={destination}>
                                        <SidebarMenuButton
                                            render={<Link href={link.path} onStart={closeMobile} />}
                                            isActive={current}
                                            aria-current={
                                                current ? (path === link.path ? 'page' : 'location') : undefined
                                            }
                                            aria-label={link.title}
                                            tooltip={link.title}
                                        >
                                            <SidebarIcon path={link.icon} />
                                            <span data-sidebar-label="">{link.title}</span>
                                        </SidebarMenuButton>
                                    </SidebarMenuItem>
                                );
                            })}
                        </SidebarMenu>
                    </SidebarGroup>
                ))}
                <SidebarGroup>
                    <SidebarGroupLabel>Quick actions</SidebarGroupLabel>
                    <SidebarMenu>
                        <SidebarMenuItem>
                            <SidebarMenuButton
                                render={<Link href="/patients/new" onStart={closeMobile} />}
                                isActive={path === '/patients/new'}
                                aria-current={path === '/patients/new' ? 'page' : undefined}
                                aria-label="Register patient"
                                tooltip="Register patient"
                            >
                                <SidebarIcon path="M12 5v14M5 12h14" />
                                <span data-sidebar-label="">Register patient</span>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                    </SidebarMenu>
                </SidebarGroup>
            </SidebarContent>
            <SidebarFooter className="clinic-staff">
                <DropdownMenu>
                    <DropdownMenuTrigger
                        className="clinic-staff-trigger flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-lg p-2 text-start hover:bg-clinic-soft data-popup-open:bg-clinic-soft [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-clinic-muted"
                        aria-label={`${props.staffName ?? 'Staff'} account options`}
                    >
                        {staffIdentity}
                        <SidebarIcon path="m8 9 4-4 4 4m-8 6 4 4 4-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                        aria-label="Staff account"
                        className="w-60"
                        side={desktop ? 'right' : 'top'}
                        sideOffset={8}
                    >
                        <DropdownMenuGroup>
                            <DropdownMenuLabel>{staffIdentity}</DropdownMenuLabel>
                            <DropdownMenuFormItem action="/logout">
                                <SidebarIcon path="M10 17l5-5-5-5m5 5H3m11-9h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5" />
                                Sign out
                            </DropdownMenuFormItem>
                        </DropdownMenuGroup>
                    </DropdownMenuContent>
                </DropdownMenu>
            </SidebarFooter>
        </Sidebar>
    );
}

function ClinicNavigationBar() {
    const { desktop } = useSidebar();
    const { clinicName } = usePage<{ clinicName?: string }>().props;
    return (
        <div className="clinic-navigation-bar">
            <SidebarTrigger />
            {!desktop && <span className="truncate text-sm font-semibold">{clinicName ?? 'Easy HMS Local'}</span>}
        </div>
    );
}

export function ClinicShell({ active, children }: { active: Destination; children: ReactNode }) {
    const { flash } = usePage();
    const notice = typeof flash.notice === 'string' ? flash.notice : '';
    return (
        <SidebarProvider className="clinic-shell">
            <a className="clinic-skip" href="#main-content">
                Skip to main content
            </a>
            <ClinicSidebar active={active} />
            <div className="clinic-inset">
                <ClinicNavigationBar />
                <main className="clinic-main" id="main-content" tabIndex={-1}>
                    <div role="status" className={notice ? 'clinic-notice' : undefined}>
                        {notice}
                    </div>
                    {children}
                </main>
            </div>
        </SidebarProvider>
    );
}

export function focusFormError(formId: string) {
    requestAnimationFrame(() => {
        const form = document.getElementById(formId);
        const control = form?.querySelector<HTMLElement>('[aria-invalid="true"], [data-form-error]');
        control?.focus();
    });
}
