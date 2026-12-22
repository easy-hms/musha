import type { ReactNode } from 'react';

export function ExamDisclosure({
    title,
    recorded,
    initiallyOpen,
    primary,
    children,
}: {
    title: string;
    recorded: boolean;
    initiallyOpen?: boolean;
    primary?: boolean;
    children: ReactNode;
}) {
    return (
        <details
            className={primary ? 'exam-disclosure exam-disclosure-primary' : 'exam-disclosure'}
            open={initiallyOpen}
        >
            <summary>
                <span>{title}</span>
                <span className="exam-entry-state" data-recorded={recorded}>
                    {recorded ? 'Has entries' : 'No entries'}
                </span>
            </summary>
            <div className="exam-disclosure-body clinic-stack">{children}</div>
        </details>
    );
}
