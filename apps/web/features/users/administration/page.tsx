import { Form, Head, http } from '@inertiajs/react';
import { useMemo, useRef, useState } from 'react';
import { ClinicShell } from '../../../ui/clinic-shell';
import {
    AdministrationDialog,
    DirectoryFilters,
    matchesDirectory,
    useDirectoryTable,
    type DirectoryValues,
} from '../../../ui/administration-table';
import { DataTable } from '../../../ui/data-table';
import { DropdownMenuFormItem, DropdownMenuItem } from '../../../ui/dropdown-menu';
import { RowActions } from '../../../ui/row-actions';
import { Sheet, SheetContent } from '../../../ui/sheet';
import { TablePage } from '../../../ui/table-page';
import { type ClinicColumn } from '../../../ui/table-features';

interface Account {
    id: string;
    name: string;
    email: string;
    role: 'staff' | 'clinician';
    disabledAt: string | null;
    passwordSetupRequired: boolean;
}

type Modal = 'create' | 'import' | { ids: string[] };
type StaffAction = 'activation' | 'setup' | 'recovery';
type StaffPanel = { account: Account; action: StaffAction; trigger: HTMLButtonElement | null; open: boolean };
const panelTitles = {
    activation: 'Set initial password',
    setup: 'Staff setup link',
    recovery: 'Staff password recovery',
};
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

function StaffRowActions({ account, onSelect }: { account: Account; onSelect: (panel: StaffPanel) => void }) {
    const trigger = useRef<HTMLButtonElement>(null);
    const select = (action: StaffAction) => onSelect({ account, action, trigger: trigger.current, open: true });
    const access = `${endpoint}/${account.id}/access`;
    return (
        <RowActions label={`Actions for ${account.name}`} triggerRef={trigger}>
            {account.passwordSetupRequired ? (
                <>
                    <DropdownMenuItem onClick={() => select('activation')}>Set initial password</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => select('setup')}>Get setup link</DropdownMenuItem>
                </>
            ) : (
                <>
                    <DropdownMenuFormItem
                        action={access}
                        fields={{ action: account.disabledAt ? 'enable' : 'disable' }}
                        errorField="action"
                    >
                        {account.disabledAt ? 'Enable account' : 'Disable account'}
                    </DropdownMenuFormItem>
                    {!account.disabledAt && (
                        <>
                            <DropdownMenuFormItem
                                action={access}
                                fields={{ action: 'revoke-sessions' }}
                                errorField="action"
                            >
                                Revoke sessions
                            </DropdownMenuFormItem>
                            <DropdownMenuItem onClick={() => select('recovery')}>
                                Get password reset link
                            </DropdownMenuItem>
                        </>
                    )}
                </>
            )}
        </RowActions>
    );
}

export default function StaffAdministration({ accounts }: { accounts: Account[] }) {
    const [filters, setFilters] = useState<DirectoryValues>({});
    const [modal, setModal] = useState<Modal>();
    const [panel, setPanel] = useState<StaffPanel>();
    const close = () => setModal(undefined);
    const closePanel = () => setPanel((current) => current && { ...current, open: false });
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
    const columns = useMemo<ClinicColumn<Account>[]>(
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
                cell: ({ row }) => <StaffRowActions account={row.original} onSelect={setPanel} />,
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
              : 'Staff setup links';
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
            {modal && (
                <AdministrationDialog title={title} onClose={close}>
                    {modal === 'create' ? (
                        <CreateAccount onSuccess={close} />
                    ) : modal === 'import' ? (
                        <ImportAccounts onImported={(ids) => setModal({ ids })} />
                    ) : (
                        <SetupLinks ids={modal.ids} />
                    )}
                </AdministrationDialog>
            )}
            <Sheet
                open={panel?.open ?? false}
                onOpenChange={(open) => {
                    if (!open) closePanel();
                }}
                onOpenChangeComplete={(open) => {
                    if (!open) setPanel((current) => (current?.open ? current : undefined));
                }}
            >
                {panel && (
                    <SheetContent
                        title={panelTitles[panel.action]}
                        description={`${panel.account.name} · ${panel.account.email} · ${roles[panel.account.role]} · ${statuses[statusOf(panel.account)]}`}
                        finalFocus={() => (panel.trigger?.isConnected ? panel.trigger : true)}
                    >
                        {panel.action === 'activation' ? (
                            <ActivateAccount accountId={panel.account.id} onSuccess={closePanel} />
                        ) : (
                            <SetupLinks ids={[panel.account.id]} recovery={panel.action === 'recovery'} />
                        )}
                    </SheetContent>
                )}
            </Sheet>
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

function ImportAccounts({ onImported }: { onImported: (ids: string[]) => void }) {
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
                    if (Array.isArray(ids) && ids.every((id) => typeof id === 'string')) onImported(ids);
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

function ActivateAccount({ accountId, onSuccess }: { accountId: string; onSuccess: () => void }) {
    return (
        <Form
            action={`${endpoint}/${accountId}/activation`}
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
    );
}

interface SetupLink {
    id: string;
    name: string;
    token: string;
}

function SetupLinks({ ids, recovery = false }: { ids: string[]; recovery?: boolean }) {
    const [links, setLinks] = useState<SetupLink[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [copied, setCopied] = useState<string>();
    async function issue() {
        setBusy(true);
        setError('');
        try {
            const response = await http.getClient().request({
                method: 'post',
                url: recovery ? `${endpoint}/${ids[0]}/recovery` : `${endpoint}/setup-links`,
                data: recovery ? {} : { ids },
                headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
            });
            setLinks((JSON.parse(response.data) as { links: SetupLink[] }).links);
        } catch {
            setError(
                `Could not generate the ${recovery ? 'reset' : 'setup'} link. Check account status and use clinic HTTPS or the clinic host.`,
            );
        } finally {
            setBusy(false);
        }
    }
    return (
        <>
            <p>
                {recovery
                    ? 'Share the reset link privately with the verified account owner. It expires in 30 minutes and works once. Generating a new link replaces the old one.'
                    : 'Share each link privately. Links expire in 48 hours and work once. Generating a new link replaces the old one.'}{' '}
                If someone is already signed in, open the link in a private browser window.
            </p>
            {window.location.hostname === '127.0.0.1' && (
                <p className="clinic-muted">
                    Links created here work only on this computer. To share them with other devices, open Staff accounts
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
                        {busy ? 'Generating…' : recovery ? 'Generate reset link' : 'Generate setup links'}
                    </button>
                </div>
            ) : (
                <ul className="clinic-stack staff-setup-links">
                    {links.map(({ id, name, token }) => {
                        const url = `${window.location.origin}/staff/${recovery ? 'recover' : 'setup'}#${token}`;
                        return (
                            <li key={id} className="clinic-field">
                                <label htmlFor={`staff-setup-link-${id}`}>
                                    {recovery ? 'Reset' : 'Setup'} link for {name}
                                </label>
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
