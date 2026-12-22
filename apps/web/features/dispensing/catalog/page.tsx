import { Form, Head, Link } from '@inertiajs/react';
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

interface CatalogItem {
    id: number;
    code: string;
    name: string;
    currency: string;
    priceMinor: number;
    onHand: number | null;
    reserved: number | null;
    threshold: number | null;
    banded: boolean;
}

type Row = CatalogItem & { kind: 'frame' | 'lens' };
const kinds = { frame: 'Frame', lens: 'Lens package' };
const currencies = { BWP: 'BWP', EUR: 'EUR', GBP: 'GBP', USD: 'USD', ZAR: 'ZAR' };
const stockStates = {
    available: 'In stock',
    reserved: 'Fully reserved',
    out: 'Out of stock',
    low: 'Low stock (including unavailable)',
    untracked: 'Not tracked',
};
const filters = [
    { name: 'name', label: 'Item name' },
    { name: 'code', label: 'Catalog code' },
    { name: 'kind', label: 'Item type', options: kinds },
    { name: 'currency', label: 'Currency', options: currencies },
    { name: 'stock', label: 'Stock status', options: stockStates },
];

function stockOf(row: Row) {
    if (row.kind === 'lens') return 'untracked';
    if (!row.onHand) return 'out';
    const available = row.onHand - (row.reserved ?? 0);
    if (available === 0) return 'reserved';
    return isLow(row) ? 'low' : 'available';
}

function isLow(row: CatalogItem) {
    return row.onHand !== null && row.onHand - (row.reserved ?? 0) <= (row.threshold ?? 0);
}

const columns: ColumnDef<Row>[] = [
    { accessorKey: 'name', header: 'Item', cell: ({ row }) => <strong>{row.original.name}</strong> },
    { accessorKey: 'code', header: 'Code' },
    { accessorFn: (row) => kinds[row.kind], id: 'kind', header: 'Type' },
    { accessorKey: 'currency', header: 'Currency' },
    {
        accessorKey: 'priceMinor',
        header: 'Price',
        enableSorting: false,
        meta: { align: 'end' },
        cell: ({ row: { original } }) =>
            original.banded
                ? 'By prescription'
                : new Intl.NumberFormat(undefined, { style: 'currency', currency: original.currency }).format(
                      original.priceMinor / 100,
                  ),
    },
    {
        accessorFn: (row) => stockStates[stockOf(row)],
        id: 'stock',
        header: 'Stock',
        cell: ({ row }) => (
            <>
                <span className="clinic-badge">
                    {stockOf(row.original) === 'low' ? 'Low stock' : stockStates[stockOf(row.original)]}
                </span>
                {row.original.kind === 'frame' && (
                    <div className="clinic-muted">
                        {row.original.onHand ?? 0} on hand · {row.original.reserved ?? 0} reserved
                    </div>
                )}
            </>
        ),
    },
    {
        id: 'manage',
        header: 'Manage',
        enableSorting: false,
        cell: ({ row: { original } }) => (
            <Link
                className="clinic-link"
                href={
                    original.kind === 'frame'
                        ? `/administration/catalog/frames/${original.id}/stock`
                        : `/administration/catalog/lenses/${original.id}/pricing`
                }
                aria-label={`${original.kind === 'frame' ? 'Manage stock for' : 'Manage pricing for'} ${original.name}`}
            >
                {original.kind === 'frame' ? 'Stock' : 'Pricing'}
            </Link>
        ),
    },
];

export default function CatalogAdministration({
    frames,
    lenses,
    lowStockOnly,
}: {
    frames: CatalogItem[];
    lenses: CatalogItem[];
    lowStockOnly: boolean;
}) {
    const [selected, setSelected] = useState<DirectoryValues>(lowStockOnly ? { stock: 'low' } : {});
    const [creating, setCreating] = useState(false);
    const rows = useMemo(
        () =>
            [
                ...frames.map((item) => ({ ...item, kind: 'frame' as const })),
                ...lenses.map((item) => ({ ...item, kind: 'lens' as const })),
            ].filter(
                (item) =>
                    matchesDirectory(item.name, selected.name) &&
                    matchesDirectory(item.code, selected.code) &&
                    (!selected.kind || selected.kind === item.kind) &&
                    (!selected.currency || selected.currency === item.currency) &&
                    (!selected.stock ||
                        (selected.stock === 'low'
                            ? item.kind === 'frame' && isLow(item)
                            : selected.stock === stockOf(item))),
            ),
        [frames, lenses, selected],
    );
    const table = useDirectoryTable(rows, columns, (row) => `${row.kind}:${row.id}`);
    return (
        <ClinicShell active="catalog">
            <Head title="Dispensing catalog" />
            <TablePage
                eyebrow="Administration"
                title="Dispensing catalog"
                description="Manage the frames and lens packages available for new quotes."
                action={
                    <button className="clinic-button" type="button" onClick={() => setCreating(true)}>
                        New catalog item
                    </button>
                }
                totalsLabel="Catalog totals"
                totals={[
                    { label: 'Items', value: frames.length + lenses.length },
                    { label: 'Frames', value: frames.length },
                    { label: 'Lens packages', value: lenses.length },
                    { label: 'Low-stock frames', value: frames.filter(isLow).length },
                ]}
                tableTitle="Catalog items"
                tableTitleId="catalog-items"
                tableDescription="Find products by code or name, or narrow by type, currency and availability."
            >
                <DirectoryFilters
                    title="Search and filter catalog"
                    fields={filters}
                    values={selected}
                    onApply={(next) => {
                        setSelected(next);
                        table.setPageIndex(0);
                    }}
                />
                <DataTable
                    className="administration-directory"
                    table={table}
                    labelledBy="catalog-items"
                    itemNames={{ singular: 'item', plural: 'items' }}
                    emptyMessage={
                        frames.length || lenses.length
                            ? 'No catalog items match these filters.'
                            : 'No catalog items yet.'
                    }
                />
            </TablePage>
            {creating && (
                <AdministrationDialog title="New catalog item" onClose={() => setCreating(false)}>
                    <CreateCatalogItem onSuccess={() => setCreating(false)} />
                </AdministrationDialog>
            )}
        </ClinicShell>
    );
}

function CreateCatalogItem({ onSuccess }: { onSuccess: () => void }) {
    const [kind, setKind] = useState('frame');
    return (
        <Form
            action="/administration/catalog"
            method="post"
            className="clinic-stack"
            onSuccess={onSuccess}
            transform={({ price, ...data }) => {
                const [whole, fraction = ''] = String(price).trim().split(/[.,]/);
                return { ...data, priceMinor: Number(whole) * 100 + Number(fraction.padEnd(2, '0')) };
            }}
        >
            {({ errors, processing }) => (
                <>
                    <label className="clinic-field" htmlFor="catalog-kind">
                        Item type
                    </label>
                    <select
                        id="catalog-kind"
                        name="kind"
                        value={kind}
                        onChange={(event) => setKind(event.target.value)}
                    >
                        {Object.entries(kinds).map(([value, label]) => (
                            <option value={value} key={value}>
                                {label}
                            </option>
                        ))}
                    </select>
                    <label className="clinic-field">
                        Catalog code
                        <input name="code" maxLength={32} required autoFocus />
                    </label>
                    <label className="clinic-field">
                        Display name
                        <input name="name" maxLength={120} required />
                    </label>
                    <div className="clinic-field">
                        <label htmlFor="catalog-currency">Currency</label>
                        <select id="catalog-currency" name="currency" defaultValue="" required>
                            <option value="" disabled>
                                Choose currency
                            </option>
                            {Object.keys(currencies).map((currency) => (
                                <option key={currency}>{currency}</option>
                            ))}
                        </select>
                    </div>
                    <label className="clinic-field">
                        Price
                        <input
                            name="price"
                            type="text"
                            inputMode="decimal"
                            pattern="[0-9]{1,7}([.,][0-9]{1,2})?"
                            placeholder="50.00"
                            required
                        />
                    </label>
                    {kind === 'frame' && (
                        <label className="clinic-field">
                            Units on hand
                            <input type="number" name="onHand" min={0} max={1000000} required />
                        </label>
                    )}
                    {Object.keys(errors).length > 0 && (
                        <p className="clinic-error" role="alert">
                            {Object.values(errors)[0]}
                        </p>
                    )}
                    <div className="clinic-actions">
                        <button className="clinic-button" type="submit" disabled={processing}>
                            Add catalog item
                        </button>
                    </div>
                </>
            )}
        </Form>
    );
}
