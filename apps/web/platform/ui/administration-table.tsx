import {
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
    type ColumnDef,
} from '@tanstack/react-table';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { FilterPanel } from './filter-panel';
import './administration-table.css';

type Filter = { name: string; label: string; options?: Record<string, string> };
export type DirectoryValues = Record<string, string>;

export function DirectoryFilters({
    title,
    fields,
    values,
    onApply,
}: {
    title: string;
    fields: Filter[];
    values: DirectoryValues;
    onApply: (values: DirectoryValues) => void;
}) {
    const id = useId();
    const [draft, setDraft] = useState(values);
    const active = fields.flatMap(({ name, label, options }) =>
        values[name] ? [`${label}: ${options?.[values[name]] ?? values[name]}`] : [],
    );
    return (
        <FilterPanel
            title={title}
            label={title}
            active={active}
            onOpen={() => setDraft(values)}
            onApply={() =>
                onApply(Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, value.trim()])))
            }
            onClear={() => {
                setDraft({});
                onApply({});
            }}
        >
            <div className="filter-grid">
                {fields.map(({ name, label, options }, index) => {
                    const fieldID = `${id}-${name}`;
                    const change = (value: string) => setDraft((current) => ({ ...current, [name]: value }));
                    return (
                        <div className="clinic-field" key={name}>
                            <label htmlFor={fieldID}>{label}</label>
                            {options ? (
                                <select
                                    id={fieldID}
                                    value={draft[name] ?? ''}
                                    onChange={(event) => change(event.target.value)}
                                >
                                    <option value="">Any</option>
                                    {Object.entries(options).map(([value, text]) => (
                                        <option key={value} value={value}>
                                            {text}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <input
                                    id={fieldID}
                                    type="search"
                                    value={draft[name] ?? ''}
                                    maxLength={254}
                                    autoComplete="off"
                                    data-filter-initial={index === 0 ? '' : undefined}
                                    onChange={(event) => change(event.target.value)}
                                />
                            )}
                        </div>
                    );
                })}
            </div>
        </FilterPanel>
    );
}

export function matchesDirectory(value: string, search?: string) {
    return !search || value.toLocaleLowerCase().includes(search.toLocaleLowerCase());
}

export function useDirectoryTable<Row>(data: Row[], columns: ColumnDef<Row>[], getRowId: (row: Row) => string) {
    return useReactTable({
        data,
        columns,
        getRowId,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        enableMultiSort: false,
        initialState: { pagination: { pageIndex: 0, pageSize: 10 } },
    });
}

export function AdministrationDialog({
    title,
    onClose,
    children,
}: {
    title: string;
    onClose: () => void;
    children: ReactNode;
}) {
    const id = useId();
    const dialog = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const current = dialog.current;
        if (current && !current.open) current.showModal();
    }, []);
    return (
        <dialog className="administration-dialog" ref={dialog} aria-labelledby={id} onClose={onClose}>
            <div className="clinic-stack">
                <header className="administration-dialog-header">
                    <h2 id={id}>{title}</h2>
                    <button
                        type="button"
                        className="clinic-button clinic-secondary"
                        onClick={() => dialog.current?.close()}
                    >
                        Close
                    </button>
                </header>
                {children}
            </div>
        </dialog>
    );
}
