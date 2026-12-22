import { Form, Head, http } from '@inertiajs/react';
import type { ColumnDef } from '@tanstack/react-table';
import { useMemo, useState } from 'react';
import { ClinicShell } from '../../../platform/clinic-shell';
import {
    AdministrationDialog,
    DirectoryFilters,
    matchesDirectory,
    useDirectoryTable,
    type DirectoryValues,
} from '../../../platform/ui/administration-table';
import { DataTable } from '../../../platform/ui/data-table';
import { TablePage } from '../../../platform/ui/table-page';

interface Account {
    id: number;
    name: string;
    email: string;
    role: 'staff' | 'clinician';
    disabledAt: string | null;
    passwordSetupRequired: boolean;
}

type Modal = 'create' | 'import' | { account: Account } | { ids: number[] };
const endpoint = '/administration/staff';
const roles = { staff: 'Clinic staff', clinician: 'Clinician' };
const statuses = { active: 'Active', pending: 'Awaiting password setup', disabled: 'Disabled' };
const statusOf = (account: Account) =>
    account.passwordSetupRequired ? 'pending' : account.disabledAt ? 'disabled' : 'active';
const staffFields = [
    { name: 'name', label: 'Staff name' },
    { name: 'email', label: 'Staff email' },
    { name: 'role', label: 'Role', options: roles },
    { name: 'status', label: 'Account status', options: statuses },
];

export default function StaffAdministration({ accounts }: { accounts: Account[] }) {
    const [filters, setFilters] = useState<DirectoryValues>({});
    const [modal, setModal] = useState<Modal>();
    const close = () => setModal(undefined);
    const rows = useMemo(
        () =>
            accounts.filter(
                (account) =>
                    matchesDirectory(account.name, filters.name) &&
                    matchesDirectory(account.email, filters.email) &&
                    (!filters.role || filters.role === account.role) &&
                    (!filters.status || filters.status === statusOf(account)),
            ),
        [accounts, filters],
    );
    const columns = useMemo<ColumnDef<Account>[]>(
        () => [
            { accessorKey: 'name', header: 'Name', cell: ({ row }) => <strong>{row.original.name}</strong> },
            { accessorKey: 'email', header: 'Email' },
            { accessorFn: (account) => roles[account.role], id: 'role', header: 'Role' },
            {
                accessorFn: (account) => statuses[statusOf(account)],
                id: 'status',
                header: 'Status',
                cell: ({ row }) => <span className="clinic-badge">{statuses[statusOf(row.original)]}</span>,
            },
            {
                id: 'actions',
                header: 'Actions',
                enableSorting: false,
                meta: { align: 'end' },
                cell: ({ row }) => (
                    <button
                        type="button"
                        className="clinic-button clinic-secondary"
                        aria-label={`Manage ${row.original.name}`}
                        onClick={() => setModal({ account: row.original })}
                    >
                        Manage
                    </button>
                ),
            },
        ],
        [],
    );
    const table = useDirectoryTable(rows, columns, (row) => String(row.id));
    const title =
        modal === 'create'
            ? 'Create staff account'
            : modal === 'import'
              ? 'Import staff from CSV'
              : modal && 'ids' in modal
                ? 'Staff setup links'
                : modal?.account.name;
    return (
        <ClinicShell active="staff">
            <Head title="Staff accounts" />
            <TablePage
                eyebrow="Administration"
                title="Staff accounts"
                description="Manage clinic staff and clinicians. Administrator accounts are managed on the host."
                action={
                    <div className="clinic-actions">
                        <button
                            className="clinic-button clinic-secondary"
                            type="button"
                            onClick={() => setModal('import')}
                        >
                            Import CSV
                        </button>
                        <button className="clinic-button" type="button" onClick={() => setModal('create')}>
                            New staff account
                        </button>
                    </div>
                }
                totalsLabel="Staff totals"
                totals={[
                    { label: 'Team members', value: accounts.length },
                    { label: 'Active', value: accounts.filter((account) => statusOf(account) === 'active').length },
                    {
                        label: 'Awaiting setup',
                        value: accounts.filter((account) => account.passwordSetupRequired).length,
                    },
                ]}
                tableTitle="Clinic team"
                tableTitleId="clinic-team"
                tableDescription="Find team members, manage access, or share a setup link."
            >
                <DirectoryFilters
                    title="Search and filter staff"
                    fields={staffFields}
                    values={filters}
                    onApply={(next) => {
                        setFilters(next);
                        table.setPageIndex(0);
                    }}
                />
                <DataTable
                    className="administration-directory"
                    table={table}
                    labelledBy="clinic-team"
                    itemNames={{ singular: 'account', plural: 'accounts' }}
                    emptyMessage={accounts.length ? 'No staff accounts match these filters.' : 'No staff accounts yet.'}
                />
            </TablePage>
            {modal && title && (
                <AdministrationDialog title={title} onClose={close}>
                    {modal === 'create' ? (
                        <CreateAccount onSuccess={close} />
                    ) : modal === 'import' ? (
                        <ImportAccounts onImported={(ids) => setModal({ ids })} />
                    ) : 'ids' in modal ? (
                        <SetupLinks ids={modal.ids} />
                    ) : (
                        <ManageAccount
                            account={modal.account}
                            onSuccess={close}
                            onLinks={() => setModal({ ids: [modal.account.id] })}
                        />
                    )}
                </AdministrationDialog>
            )}
        </ClinicShell>
    );
}

function CreateAccount({ onSuccess }: { onSuccess: () => void }) {
    return (
        <Form action={endpoint} method="post" className="clinic-stack" onSuccess={onSuccess}>
            {({ errors, processing }) => (
                <>
                    <label className="clinic-field">
                        Staff name
                        <input name="name" maxLength={120} required autoFocus />
                    </label>
                    <label className="clinic-field">
                        Staff email
                        <input name="email" type="email" maxLength={254} required />
                    </label>
                    <label className="clinic-field">
                        Role
                        <select name="role">
                            {Object.entries(roles).map(([value, label]) => (
                                <option value={value} key={value}>
                                    {label}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className="clinic-field">
                        Initial password
                        <input
                            name="password"
                            type="password"
                            autoComplete="new-password"
                            minLength={12}
                            maxLength={72}
                            required
                        />
                    </label>
                    <FormError errors={errors} />
                    <div className="clinic-actions">
                        <button type="submit" className="clinic-button" disabled={processing}>
                            Create account
                        </button>
                    </div>
                </>
            )}
        </Form>
    );
}

function ImportAccounts({ onImported }: { onImported: (ids: number[]) => void }) {
    return (
        <>
            <p>
                Upload up to 100 staff or clinician accounts. No passwords or email server needed: share setup links
                privately after import.
            </p>
            <pre>
                <code>{'name,email,role\nAlex Taylor,alex@example.test,staff'}</code>
            </pre>
            <Form
                action={`${endpoint}/import`}
                method="post"
                className="clinic-stack"
                errorBag="staffImport"
                onSuccess={(page) => {
                    const ids = page.flash?.importedStaffIds;
                    if (Array.isArray(ids) && ids.every((id) => typeof id === 'number')) onImported(ids);
                }}
            >
                {({ errors, processing }) => (
                    <>
                        <label className="clinic-field">
                            Staff CSV file
                            <input
                                type="file"
                                name="csv"
                                accept=".csv,text/csv"
                                required
                                autoFocus
                                aria-invalid={Boolean(errors.csv)}
                            />
                        </label>
                        <FormError errors={errors} />
                        <div className="clinic-actions">
                            <button className="clinic-button" type="submit" disabled={processing}>
                                Import staff
                            </button>
                        </div>
                    </>
                )}
            </Form>
        </>
    );
}

function ManageAccount({
    account,
    onSuccess,
    onLinks,
}: {
    account: Account;
    onSuccess: () => void;
    onLinks: () => void;
}) {
    if (account.passwordSetupRequired)
        return (
            <>
                <p>{account.email} · Awaiting password setup</p>
                <div className="clinic-actions">
                    <button type="button" className="clinic-button" onClick={onLinks}>
                        Get setup link
                    </button>
                </div>
                <details>
                    <summary>Set initial password manually</summary>
                    <Form
                        action={`${endpoint}/${account.id}/activation`}
                        method="post"
                        className="clinic-stack"
                        onSuccess={onSuccess}
                    >
                        {({ errors, processing }) => (
                            <>
                                <label className="clinic-field">
                                    Initial password
                                    <input
                                        type="password"
                                        name="password"
                                        autoComplete="new-password"
                                        minLength={12}
                                        maxLength={72}
                                        required
                                    />
                                </label>
                                <label className="clinic-field">
                                    Confirm initial password
                                    <input
                                        type="password"
                                        name="passwordConfirmation"
                                        autoComplete="new-password"
                                        minLength={12}
                                        maxLength={72}
                                        required
                                    />
                                </label>
                                <FormError errors={errors} />
                                <div className="clinic-actions">
                                    <button className="clinic-button" type="submit" disabled={processing}>
                                        Activate account
                                    </button>
                                </div>
                            </>
                        )}
                    </Form>
                </details>
            </>
        );
    return (
        <>
            <p>
                {account.email} · {roles[account.role]} · {statuses[statusOf(account)]}
            </p>
            <Form action={`${endpoint}/${account.id}/access`} method="post" onSuccess={onSuccess}>
                {({ errors, processing }) => (
                    <>
                        <FormError errors={errors} />
                        <div className="clinic-actions">
                            <button
                                type="submit"
                                className="clinic-button clinic-secondary"
                                name="action"
                                value={account.disabledAt ? 'enable' : 'disable'}
                                disabled={processing}
                            >
                                {account.disabledAt ? 'Enable account' : 'Disable account'}
                            </button>
                            {!account.disabledAt && (
                                <button
                                    type="submit"
                                    className="clinic-button clinic-secondary"
                                    name="action"
                                    value="revoke-sessions"
                                    disabled={processing}
                                >
                                    Revoke sessions
                                </button>
                            )}
                        </div>
                    </>
                )}
            </Form>
        </>
    );
}

interface SetupLink {
    id: number;
    name: string;
    token: string;
}

function SetupLinks({ ids }: { ids: number[] }) {
    const [links, setLinks] = useState<SetupLink[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [copied, setCopied] = useState<number>();
    async function issue() {
        setBusy(true);
        setError('');
        try {
            const response = await http.getClient().request({
                method: 'post',
                url: `${endpoint}/setup-links`,
                data: { ids },
                headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
            });
            setLinks((JSON.parse(response.data) as { links: SetupLink[] }).links);
        } catch {
            setError(
                'Could not generate links. Check that the accounts are still pending and use the clinic HTTPS address or the clinic Mac.',
            );
        } finally {
            setBusy(false);
        }
    }
    return (
        <>
            <p>
                Share each link privately. If you’re helping someone on the clinic Mac, open the link in a private
                browser window. Links expire in 48 hours and work once. Generating a new link replaces the old one.
            </p>
            {window.location.hostname === '127.0.0.1' && (
                <p className="clinic-muted">
                    Links created here work only on this Mac. To share them with other devices, open Staff accounts
                    through the clinic’s LAN HTTPS address.
                </p>
            )}
            {error && (
                <p className="clinic-error" role="alert">
                    {error}
                </p>
            )}
            {links.length === 0 ? (
                <div className="clinic-actions">
                    <button className="clinic-button" type="button" onClick={() => void issue()} disabled={busy}>
                        {busy ? 'Generating…' : 'Generate setup links'}
                    </button>
                </div>
            ) : (
                <ul className="clinic-stack staff-setup-links">
                    {links.map(({ id, name, token }) => {
                        const url = `${window.location.origin}/staff/setup#${token}`;
                        return (
                            <li key={id} className="clinic-field">
                                <label htmlFor={`staff-setup-link-${id}`}>Setup link for {name}</label>
                                <input
                                    id={`staff-setup-link-${id}`}
                                    readOnly
                                    value={url}
                                    onFocus={(event) => event.currentTarget.select()}
                                />
                                <div className="clinic-actions">
                                    <button
                                        className="clinic-button clinic-secondary"
                                        type="button"
                                        onClick={() => {
                                            if (!navigator.clipboard) {
                                                setError('Select and copy the link manually.');
                                                return;
                                            }
                                            void navigator.clipboard.writeText(url).then(
                                                () => setCopied(id),
                                                () => setError('Select and copy the link manually.'),
                                            );
                                        }}
                                    >
                                        {copied === id ? 'Copied' : 'Copy link'}
                                    </button>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </>
    );
}

function FormError({ errors }: { errors: Record<string, string> }) {
    const message = Object.values(errors)[0];
    return message ? (
        <p className="clinic-error" role="alert">
            {message}
        </p>
    ) : null;
}
