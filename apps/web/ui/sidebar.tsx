import { Dialog } from '@base-ui/react/dialog';
import { Tooltip } from '@base-ui/react/tooltip';
import { useRender } from '@base-ui/react/use-render';
import {
    createContext,
    useContext,
    useEffect,
    useId,
    useState,
    useSyncExternalStore,
    type ComponentProps,
    type ReactNode,
} from 'react';
import './sidebar.css';

const desktopQuery = '(min-width: 52rem)';
const storageKey = 'easy-hms-musha:sidebar';
const controlStyle =
    'sidebar-control inline-grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg text-clinic-ink hover:bg-clinic-soft';

function subscribe(onChange: () => void) {
    const query = window.matchMedia(desktopQuery);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
}

const SidebarContext = createContext<{
    desktop: boolean;
    open: boolean;
    id: string;
    closeMobile: () => void;
    toggle: () => void;
} | null>(null);

export function useSidebar() {
    const sidebar = useContext(SidebarContext);
    if (!sidebar) throw new Error('Sidebar components require SidebarProvider');
    return sidebar;
}

export function SidebarProvider(props: ComponentProps<'div'>) {
    const desktop = useSyncExternalStore(
        subscribe,
        () => window.matchMedia(desktopQuery).matches,
        () => true,
    );
    const [desktopOpen, setDesktopOpen] = useState(() => {
        try {
            return window.localStorage.getItem(storageKey) !== 'collapsed';
        } catch {
            return true;
        }
    });
    const [mobileOpen, setMobileOpen] = useState(false);
    const id = useId();

    useEffect(() => {
        if (desktop) setMobileOpen(false);
    }, [desktop]);

    const open = desktop ? desktopOpen : mobileOpen;
    return (
        <SidebarContext.Provider
            value={{
                desktop,
                open,
                id,
                closeMobile: () => setMobileOpen(false),
                toggle: () => {
                    setDesktopOpen(!desktopOpen);
                    try {
                        window.localStorage.setItem(storageKey, desktopOpen ? 'collapsed' : 'expanded');
                    } catch {
                        return;
                    }
                },
            }}
        >
            <Tooltip.Provider>
                <Dialog.Root open={!desktop && mobileOpen} onOpenChange={setMobileOpen}>
                    <div data-slot="sidebar-wrapper" {...props} />
                </Dialog.Root>
            </Tooltip.Provider>
        </SidebarContext.Provider>
    );
}

export function Sidebar({ children }: { children: ReactNode }) {
    const { desktop, open, id } = useSidebar();
    if (!desktop) {
        return (
            <Dialog.Portal>
                <Dialog.Backdrop className="sidebar-backdrop" />
                <Dialog.Popup data-slot="sidebar" data-mobile="" className="sidebar-drawer">
                    <div className="sidebar-drawer-heading">
                        <Dialog.Title className="text-sm font-semibold">Clinic navigation</Dialog.Title>
                        <Dialog.Close className={controlStyle} aria-label="Close navigation">
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path d="m6 6 12 12M18 6 6 18" />
                            </svg>
                        </Dialog.Close>
                    </div>
                    {children}
                </Dialog.Popup>
            </Dialog.Portal>
        );
    }

    return (
        <aside data-slot="sidebar" data-state={open ? 'expanded' : 'collapsed'} id={id}>
            {children}
        </aside>
    );
}

export function SidebarTrigger() {
    const { desktop, open, id, toggle } = useSidebar();
    const icon = (
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="M9 5v14" />
        </svg>
    );
    if (!desktop) {
        return (
            <Dialog.Trigger className={controlStyle} aria-label="Open navigation">
                {icon}
            </Dialog.Trigger>
        );
    }
    const label = open ? 'Collapse sidebar' : 'Expand sidebar';
    return (
        <button
            className={controlStyle}
            type="button"
            aria-label={label}
            aria-controls={id}
            aria-expanded={open}
            onClick={toggle}
        >
            {icon}
        </button>
    );
}

export function SidebarHeader(props: ComponentProps<'div'>) {
    return <div data-slot="sidebar-header" className="p-2" {...props} />;
}

export function SidebarContent(props: ComponentProps<'nav'>) {
    return <nav data-slot="sidebar-content" {...props} />;
}

export function SidebarFooter({ className = '', ...props }: ComponentProps<'div'>) {
    return <div data-slot="sidebar-footer" className={`p-2 ${className}`} {...props} />;
}

export function SidebarGroup(props: ComponentProps<'div'>) {
    return <div data-slot="sidebar-group" className="px-2 py-1" {...props} />;
}

export function SidebarGroupLabel(props: ComponentProps<'p'>) {
    return <p data-slot="sidebar-group-label" className="px-3 py-1 text-xs font-medium text-clinic-muted" {...props} />;
}

export function SidebarMenu(props: ComponentProps<'ul'>) {
    return <ul data-slot="sidebar-menu" className="grid gap-1" {...props} />;
}

export function SidebarMenuItem(props: ComponentProps<'li'>) {
    return <li data-slot="sidebar-menu-item" {...props} />;
}

export function SidebarMenuButton({
    render,
    isActive = false,
    tooltip,
    className = '',
    ...props
}: useRender.ComponentProps<'button'> & { isActive?: boolean; tooltip?: string }) {
    const { desktop, open } = useSidebar();
    const button = useRender({
        defaultTagName: 'button',
        render,
        props: {
            className: `flex min-h-9 w-full items-center gap-2 rounded-lg px-3 py-1 text-sm no-underline hover:bg-clinic-soft hover:text-clinic-accent data-active:bg-clinic-soft data-active:font-semibold data-active:text-clinic-accent data-active:underline data-active:underline-offset-2 ${className}`,
            ...props,
        },
        state: { slot: 'sidebar-menu-button', active: isActive },
    });

    if (!tooltip || !desktop || open) return button;
    return (
        <Tooltip.Root>
            <Tooltip.Trigger render={button} />
            <Tooltip.Portal>
                <Tooltip.Positioner side="right" sideOffset={8} className="z-30">
                    <Tooltip.Popup className="sidebar-tooltip rounded-md bg-clinic-ink px-2 py-1 text-xs text-clinic-surface">
                        {tooltip}
                    </Tooltip.Popup>
                </Tooltip.Positioner>
            </Tooltip.Portal>
        </Tooltip.Root>
    );
}
