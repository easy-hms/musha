import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import './filter-panel.css';

export function FilterPanel({
    title,
    label,
    active,
    onOpen,
    onApply,
    onClear,
    children,
}: {
    title: string;
    label: string;
    active: string[];
    onOpen: () => void;
    onApply: () => void;
    onClear: () => void;
    children: ReactNode;
}) {
    const [expanded, setExpanded] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    const form = useRef<HTMLFormElement>(null);
    const formID = useId();

    useEffect(() => {
        if (expanded) form.current?.querySelector<HTMLElement>('[data-filter-initial]')?.focus({ preventScroll: true });
    }, [expanded]);

    function close() {
        setExpanded(false);
        trigger.current?.focus();
    }

    return (
        <div className="filter-tool">
            <button
                ref={trigger}
                type="button"
                className="filter-trigger"
                aria-expanded={expanded}
                aria-controls={formID}
                onClick={() => {
                    if (expanded) close();
                    else {
                        onOpen();
                        setExpanded(true);
                    }
                }}
            >
                <svg
                    width="19"
                    height="19"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    aria-hidden="true"
                >
                    <circle cx="10.5" cy="10.5" r="6.5" />
                    <path d="m16 16 4 4" strokeLinecap="round" />
                </svg>
                <span>{title}</span>
                {active.length > 0 && <span className="clinic-badge">{active.length} active</span>}
                <svg
                    className="filter-chevron"
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    aria-hidden="true"
                >
                    <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
            </button>
            <form
                ref={form}
                id={formID}
                role="search"
                aria-label={label}
                hidden={!expanded}
                onKeyDown={(event) => {
                    if (event.key === 'Escape' && !event.defaultPrevented) {
                        event.preventDefault();
                        close();
                    }
                }}
                onSubmit={(event) => {
                    event.preventDefault();
                    onApply();
                }}
            >
                <div className="filter-reveal">
                    <div className="filter-clip">
                        <div className="filter-panel">
                            <p className="clinic-muted">
                                Use any combination of fields. Results must match all filters you apply.
                            </p>
                            {children}
                            <div className="clinic-actions filter-actions">
                                <button type="button" className="clinic-button clinic-secondary" onClick={onClear}>
                                    Reset
                                </button>
                                <button type="submit" className="clinic-button">
                                    Apply filters
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </form>
            {active.length > 0 && (
                <div className="filter-summary">
                    <ul aria-label="Applied filters">
                        {active.map((item) => (
                            <li key={item}>{item}</li>
                        ))}
                    </ul>
                    <button type="button" className="clinic-button clinic-secondary" onClick={onClear}>
                        Clear filters
                    </button>
                </div>
            )}
        </div>
    );
}

export function FilterDateRange({
    label,
    from,
    to,
    onFrom,
    onTo,
}: {
    label: string;
    from: string;
    to: string;
    onFrom: (value: string) => void;
    onTo: (value: string) => void;
}) {
    const id = useId();
    return (
        <fieldset className="filter-range">
            <legend>{label}</legend>
            <div className="filter-grid">
                <div className="clinic-field">
                    <label htmlFor={`${id}-from`}>From</label>
                    <input
                        id={`${id}-from`}
                        type="date"
                        value={from}
                        min="0001-01-01"
                        max={to || '9999-12-31'}
                        onChange={(event) => onFrom(event.target.value)}
                    />
                </div>
                <div className="clinic-field">
                    <label htmlFor={`${id}-to`}>Through</label>
                    <input
                        id={`${id}-to`}
                        type="date"
                        value={to}
                        min={from || '0001-01-01'}
                        max="9999-12-31"
                        onChange={(event) => onTo(event.target.value)}
                    />
                </div>
            </div>
        </fieldset>
    );
}
