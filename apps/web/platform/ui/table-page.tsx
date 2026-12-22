import type { ReactNode } from 'react';
import './table-page.css';

export function TablePage({
    eyebrow,
    title,
    description,
    action,
    totalsLabel,
    totals,
    tableTitle,
    tableTitleId,
    tableDescription,
    children,
}: {
    eyebrow: string;
    title: string;
    description: string;
    action?: ReactNode;
    totalsLabel: string;
    totals: { label: string; value: number }[];
    tableTitle: string;
    tableTitleId: string;
    tableDescription: string;
    children: ReactNode;
}) {
    return (
        <>
            <header className="clinic-heading clinic-heading-action">
                <div>
                    <p className="clinic-eyebrow">{eyebrow}</p>
                    <h1>{title}</h1>
                    <p>{description}</p>
                </div>
                {action}
            </header>
            <dl className="table-page-metrics" aria-label={totalsLabel}>
                {totals.map(({ label, value }) => (
                    <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                    </div>
                ))}
            </dl>
            <section className="clinic-card table-page-card">
                <header className="table-page-toolbar">
                    <h2 id={tableTitleId}>{tableTitle}</h2>
                    <p className="clinic-muted">{tableDescription}</p>
                </header>
                {children}
            </section>
        </>
    );
}
