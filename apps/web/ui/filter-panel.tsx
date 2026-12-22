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
        <div className="px-4 pb-4">
            <button
                ref={trigger}
                type="button"
                className="group flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg border border-clinic-control bg-clinic-surface px-3 py-2 text-start text-sm text-clinic-ink hover:border-clinic-accent hover:bg-clinic-soft aria-expanded:border-clinic-accent aria-expanded:bg-clinic-soft"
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
                    className="size-4 shrink-0 text-clinic-accent"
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
                    className="filter-chevron ms-auto size-4 shrink-0 text-clinic-accent group-aria-expanded:rotate-180"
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
                    <div className="min-h-0 overflow-clip">
                        <div className="mt-3 grid gap-4 rounded-xl border border-clinic-line bg-clinic-canvas p-4">
                            <p className="text-sm text-clinic-muted">
                                Use any combination of fields. Results must match all filters you apply.
                            </p>
                            {children}
                            <div className="clinic-actions justify-end">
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
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <ul className="flex flex-wrap items-center gap-2" aria-label="Applied filters">
                        {active.map((item) => (
                            <li key={item} className="clinic-badge wrap-anywhere">
                                {item}
                            </li>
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
        <fieldset className="m-0 min-w-0 border-0 p-0">
            <legend className="mb-1 p-0 text-xs font-semibold text-clinic-muted">{label}</legend>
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
