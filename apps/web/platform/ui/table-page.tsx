import type { ReactNode } from 'react';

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
            <dl
                className="mb-6 grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-3"
                aria-label={totalsLabel}
            >
                {totals.map(({ label, value }) => (
                    <div key={label} className="grid gap-1 rounded-xl border border-clinic-line bg-clinic-surface p-4">
                        <dt className="text-sm text-clinic-muted">{label}</dt>
                        <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
                    </div>
                ))}
            </dl>
            <section className="clinic-card p-0">
                <header className="grid gap-1 p-4">
                    <h2 id={tableTitleId}>{tableTitle}</h2>
                    <p className="text-sm text-clinic-muted">{tableDescription}</p>
                </header>
                {children}
            </section>
        </>
    );
}
