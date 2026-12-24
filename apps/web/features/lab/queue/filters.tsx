import { useState } from 'react';
import { FilterDateRange, FilterPanel } from '../../../ui/filter-panel';

export const emptyLabFilters = { number: '', visitNumber: '', frame: '', lens: '', from: '', to: '' };
export type LabFilters = typeof emptyLabFilters;

const fields = [
    { name: 'number', label: 'Lab order number', numeric: true },
    { name: 'visitNumber', label: 'Visit number', numeric: true },
    { name: 'frame', label: 'Frame', numeric: false },
    { name: 'lens', label: 'Lens package', numeric: false },
] as const;

export function labFilterLabels({ number, visitNumber, frame, lens, from, to }: LabFilters) {
    return [
        number && `Lab order #${number}`,
        visitNumber && `Visit #${visitNumber}`,
        frame && `Frame: ${frame}`,
        lens && `Lens: ${lens}`,
        from && `Submitted from: ${from}`,
        to && `Submitted through: ${to}`,
    ].filter(Boolean);
}

export function LabSearch({ applied, onApply }: { applied: LabFilters; onApply: (filters: LabFilters) => void }) {
    const [draft, setDraft] = useState(applied);

    function update(field: keyof LabFilters, value: string) {
        setDraft((current) => ({ ...current, [field]: value }));
    }

    return (
        <FilterPanel
            title="Search and filter lab orders"
            label="Lab order filters"
            active={labFilterLabels(applied)}
            onOpen={() => setDraft(applied)}
            onApply={() => onApply({ ...draft, frame: draft.frame.trim(), lens: draft.lens.trim() })}
            onClear={() => {
                setDraft(emptyLabFilters);
                onApply(emptyLabFilters);
            }}
        >
            <div className="filter-grid">
                {fields.map(({ name, label, numeric }) => {
                    return (
                        <div className="clinic-field" key={name}>
                            <label htmlFor={`lab-filter-${name}`}>{label}</label>
                            <input
                                id={`lab-filter-${name}`}
                                data-filter-initial={name === 'number' ? '' : undefined}
                                type={numeric ? 'text' : 'search'}
                                inputMode={numeric ? 'numeric' : undefined}
                                autoComplete="off"
                                pattern={numeric ? '[1-9][0-9]{0,18}' : undefined}
                                maxLength={numeric ? 19 : 100}
                                value={draft[name]}
                                onChange={(event) => update(name, event.target.value)}
                            />
                        </div>
                    );
                })}
            </div>
            <FilterDateRange
                label="Submitted date (clinic local time)"
                from={draft.from}
                to={draft.to}
                onFrom={(value) => update('from', value)}
                onTo={(value) => update('to', value)}
            />
        </FilterPanel>
    );
}
