import { useState } from 'react';
import { FilterDateRange, FilterPanel } from '../../../ui/filter-panel';

export const emptyVisitFilters = { patientName: '', visitNumber: '', stage: 'all', from: '', to: '' };
export type VisitFilters = typeof emptyVisitFilters;

export const stages: Record<string, string> = {
    all: 'All statuses',
    consulting: 'In consultation',
    consultation_completed: 'Any completed consultation',
    consultation_done: 'Consultation complete · no order',
    dispensing: 'Dispensing & billing',
    payment_due: 'Payment due',
    lab: 'Ready for lab submission',
    lab_fulfillment: 'Lab fulfillment in progress',
    lab_recovery: 'Lab cancelled · billing follow-up',
    handover: 'Awaiting handover',
    complete: 'Handed over',
    cancelled: 'Dispensing cancelled',
};

export function visitFilterLabels({ patientName, visitNumber, stage, from, to }: VisitFilters) {
    return [
        patientName && `Patient: ${patientName}`,
        visitNumber && `Visit #${visitNumber}`,
        stage !== 'all' && stages[stage],
        from && `Check-in from: ${from}`,
        to && `Check-in through: ${to}`,
    ].filter((label): label is string => Boolean(label));
}

export function VisitSearch({ applied, onApply }: { applied: VisitFilters; onApply: (filters: VisitFilters) => void }) {
    const [draft, setDraft] = useState(applied);

    function update(field: keyof VisitFilters, value: string) {
        setDraft((current) => ({ ...current, [field]: value }));
    }

    return (
        <FilterPanel
            title="Search and filter visits"
            label="Visit search filters"
            active={visitFilterLabels(applied)}
            onOpen={() => setDraft(applied)}
            onApply={() =>
                onApply({ ...draft, patientName: draft.patientName.trim(), visitNumber: draft.visitNumber.trim() })
            }
            onClear={() => {
                setDraft(emptyVisitFilters);
                onApply(emptyVisitFilters);
            }}
        >
            <div className="filter-grid">
                <div className="clinic-field">
                    <label htmlFor="queue-patient">Patient name</label>
                    <input
                        data-filter-initial
                        id="queue-patient"
                        type="search"
                        autoComplete="off"
                        placeholder="First or last name"
                        maxLength={100}
                        value={draft.patientName}
                        onChange={(event) => update('patientName', event.target.value)}
                    />
                </div>
                <div className="clinic-field">
                    <label htmlFor="queue-visit">Visit number</label>
                    <input
                        id="queue-visit"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="e.g. 1024"
                        pattern="0*[1-9][0-9]*"
                        maxLength={19}
                        value={draft.visitNumber}
                        onChange={(event) => update('visitNumber', event.target.value)}
                    />
                </div>
                <div className="clinic-field">
                    <label htmlFor="queue-stage">Visit status</label>
                    <select
                        id="queue-stage"
                        value={draft.stage}
                        onChange={(event) => update('stage', event.target.value)}
                    >
                        {Object.entries(stages).map(([value, label]) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}
                    </select>
                </div>
            </div>
            <FilterDateRange
                label="Check-in date (clinic local)"
                from={draft.from}
                to={draft.to}
                onFrom={(value) => update('from', value)}
                onTo={(value) => update('to', value)}
            />
        </FilterPanel>
    );
}
