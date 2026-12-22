import type { ReactNode, Ref } from 'react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from './dropdown-menu';

export function RowActions({
    label,
    children,
    triggerRef,
}: {
    label: string;
    children: ReactNode;
    triggerRef?: Ref<HTMLButtonElement>;
}) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                ref={triggerRef}
                className="inline-grid size-11 cursor-pointer place-items-center rounded-lg text-clinic-muted hover:bg-clinic-soft hover:text-clinic-accent data-popup-open:bg-clinic-soft data-popup-open:text-clinic-accent"
                aria-label={label}
            >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                    <circle cx="5" cy="12" r="1.7" />
                    <circle cx="12" cy="12" r="1.7" />
                    <circle cx="19" cy="12" r="1.7" />
                </svg>
            </DropdownMenuTrigger>
            <DropdownMenuContent aria-label={label}>{children}</DropdownMenuContent>
        </DropdownMenu>
    );
}
