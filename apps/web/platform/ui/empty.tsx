import type { ReactNode } from 'react';

const iconPaths = {
    inbox: 'M3 13l3-7h12l3 7v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5Zm0 0h5l2 3h4l2-3h5',
    calendar: 'M8 3v4m8-4v4M4 10h16M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
    history: 'M12 8v4l3 2M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z',
};

export type EmptyIcon = keyof typeof iconPaths;

export function Empty({
    title,
    description,
    icon = 'inbox',
    action,
}: {
    title: string;
    description?: string;
    icon?: EmptyIcon;
    action?: ReactNode;
}) {
    return (
        <div className="empty-state grid min-w-0 content-start justify-items-center gap-3 p-4 text-center wrap-anywhere">
            <span
                className="grid size-9 place-items-center rounded-lg bg-clinic-soft text-clinic-accent"
                aria-hidden="true"
            >
                <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    focusable="false"
                >
                    <path d={iconPaths[icon]} />
                </svg>
            </span>
            <div className="grid max-w-[34ch] gap-1">
                <p className="text-base font-semibold">{title}</p>
                {description && <p className="text-sm text-clinic-muted">{description}</p>}
            </div>
            {action}
        </div>
    );
}
