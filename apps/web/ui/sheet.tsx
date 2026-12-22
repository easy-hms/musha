import { Dialog } from '@base-ui/react/dialog';
import type { ReactNode } from 'react';

export function Sheet(props: Pick<Dialog.Root.Props, 'open' | 'onOpenChange' | 'onOpenChangeComplete' | 'children'>) {
    return <Dialog.Root {...props} />;
}

export function SheetContent({
    title,
    description,
    children,
    finalFocus,
}: Pick<Dialog.Popup.Props, 'finalFocus'> & {
    title: string;
    description: string;
    children: ReactNode;
}) {
    return (
        <Dialog.Portal>
            <Dialog.Backdrop
                data-slot="sheet-overlay"
                className="fixed inset-0 z-50 bg-black/40 motion-safe:transition-opacity motion-safe:duration-200 data-starting-style:opacity-0 data-ending-style:opacity-0"
            />
            <Dialog.Popup
                data-slot="sheet-content"
                finalFocus={finalFocus}
                className="fixed inset-y-0 right-0 z-60 flex w-full max-w-lg flex-col border-l border-clinic-line bg-clinic-surface text-clinic-ink shadow-xl outline-none motion-safe:transition-transform motion-safe:duration-200 data-starting-style:translate-x-full data-ending-style:translate-x-full"
            >
                <header className="flex items-start justify-between gap-4 border-b border-clinic-line p-5 sm:px-6">
                    <div className="grid gap-1">
                        <Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title>
                        <Dialog.Description className="text-sm text-clinic-muted">{description}</Dialog.Description>
                    </div>
                    <Dialog.Close
                        aria-label="Close panel"
                        className="inline-grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg text-clinic-muted hover:bg-clinic-soft hover:text-clinic-accent"
                    >
                        <svg
                            viewBox="0 0 24 24"
                            width="20"
                            height="20"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            aria-hidden="true"
                        >
                            <path d="m6 6 12 12M18 6 6 18" />
                        </svg>
                    </Dialog.Close>
                </header>
                <div className="grid min-h-0 content-start gap-4 overflow-y-auto overscroll-contain p-5 sm:px-6">
                    {children}
                </div>
            </Dialog.Popup>
        </Dialog.Portal>
    );
}
