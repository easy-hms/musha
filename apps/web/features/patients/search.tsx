import { useState } from 'react';
import { FilterDateRange, FilterPanel } from '../../platform/ui/filter-panel';

export type PatientFilters = {
    name: string;
    patientId: string;
    birthDate: string;
    status: string;
    lastVisitFrom: string;
    lastVisitTo: string;
};

export const emptyFilters: PatientFilters = {
    name: '',
    patientId: '',
    birthDate: '',
    status: 'all',
    lastVisitFrom: '',
    lastVisitTo: '',
};

const statusOptions = [
    { value: 'all', label: 'All statuses' },
    { value: 'checked_in', label: 'Checked in' },
    { value: 'new', label: 'New patient' },
    { value: 'seen', label: 'Seen before' },
    { value: 'archived', label: 'Archived and merged' },
];

export function filterLabels(filters: PatientFilters) {
    return [
        filters.name && `Name: ${filters.name}`,
        filters.patientId && `ID: #${filters.patientId}`,
        filters.birthDate && `Born: ${filters.birthDate}`,
        filters.status !== 'all' && statusOptions.find(({ value }) => value === filters.status)?.label,
        filters.lastVisitFrom && `Last visit from: ${filters.lastVisitFrom}`,
        filters.lastVisitTo && `Last visit through: ${filters.lastVisitTo}`,
    ].filter((label): label is string => Boolean(label));
}

export function PatientSearch({
    applied,
    onApply,
}: {
    applied: PatientFilters;
    onApply: (filters: PatientFilters) => void;
}) {
    const [draft, setDraft] = useState(applied);

    function update(field: keyof PatientFilters, value: string) {
        setDraft((current) => ({ ...current, [field]: value }));
    }

    return (
        <FilterPanel
            title="Search and filter patients"
            label="Patient search filters"
            active={filterLabels(applied)}
            onOpen={() => setDraft(applied)}
            onApply={() => onApply({ ...draft, name: draft.name.trim(), patientId: draft.patientId.trim() })}
            onClear={() => {
                setDraft(emptyFilters);
                onApply(emptyFilters);
            }}
        >
            <div className="filter-grid">
                <div className="clinic-field">
                    <label htmlFor="filter-name">Patient name</label>
                    <input
                        data-filter-initial
                        id="filter-name"
                        type="search"
                        autoComplete="off"
                        placeholder="First or last name"
                        maxLength={100}
                        value={draft.name}
                        onChange={(event) => update('name', event.target.value)}
                    />
                </div>
                <div className="clinic-field">
                    <label htmlFor="filter-id">Patient ID</label>
                    <input
                        id="filter-id"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="e.g. 1024"
                        pattern="0*[1-9][0-9]*"
                        maxLength={19}
                        value={draft.patientId}
                        onChange={(event) => update('patientId', event.target.value)}
                    />
                </div>
                <div className="clinic-field">
                    <label htmlFor="filter-birth-date">Date of birth</label>
                    <input
                        id="filter-birth-date"
                        type="date"
                        min="0001-01-01"
                        max="9999-12-31"
                        value={draft.birthDate}
                        onChange={(event) => update('birthDate', event.target.value)}
                    />
                </div>
                <div className="clinic-field">
                    <label htmlFor="filter-status">Visit status</label>
                    <select
                        id="filter-status"
                        value={draft.status}
                        onChange={(event) => update('status', event.target.value)}
                    >
                        {statusOptions.map(({ value, label }) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}
                    </select>
                </div>
            </div>
            <FilterDateRange
                label="Last visit date"
                from={draft.lastVisitFrom}
                to={draft.lastVisitTo}
                onFrom={(value) => update('lastVisitFrom', value)}
                onTo={(value) => update('lastVisitTo', value)}
            />
        </FilterPanel>
    );
}
