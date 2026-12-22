import { useId, type ReactNode } from 'react';
import './row-actions.css';

export function RowActions({ label, children }: { label: string; children: ReactNode }) {
    const id = useId();
    return (
        <>
            <button type="button" className="row-actions-trigger" aria-label={label} popoverTarget={id}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                    <circle cx="5" cy="12" r="1.7" />
                    <circle cx="12" cy="12" r="1.7" />
                    <circle cx="19" cy="12" r="1.7" />
                </svg>
            </button>
            <div id={id} popover="auto" className="row-actions" role="group" aria-label={label}>
                {children}
            </div>
        </>
    );
}
