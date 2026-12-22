import { Menu } from '@base-ui/react/menu';
import { Form, Link } from '@inertiajs/react';
import { createContext, useContext, useRef, type ComponentProps, type ReactNode } from 'react';

const CloseMenu = createContext<() => void>(() => {});

export function DropdownMenu({ children }: { children: ReactNode }) {
    const actions = useRef<Menu.Root.Actions>(null);
    return (
        <CloseMenu.Provider value={() => actions.current?.close()}>
            <Menu.Root modal={false} actionsRef={actions}>
                {children}
            </Menu.Root>
        </CloseMenu.Provider>
    );
}

export function DropdownMenuTrigger(props: Menu.Trigger.Props) {
    return <Menu.Trigger data-slot="dropdown-menu-trigger" {...props} />;
}

export function DropdownMenuContent({
    align = 'end',
    side = 'bottom',
    sideOffset = 4,
    className = '',
    ...props
}: Omit<Menu.Popup.Props, 'className'> &
    Pick<Menu.Positioner.Props, 'align' | 'side' | 'sideOffset'> & { className?: string }) {
    return (
        <Menu.Portal>
            <Menu.Positioner className="z-60" align={align} side={side} sideOffset={sideOffset}>
                <Menu.Popup
                    data-slot="dropdown-menu-content"
                    className={`max-h-(--available-height) min-w-40 max-w-(--available-width) overflow-y-auto rounded-lg border border-clinic-line bg-clinic-surface p-1 text-clinic-ink shadow-md outline-none ${className}`}
                    {...props}
                />
            </Menu.Positioner>
        </Menu.Portal>
    );
}

const itemStyle =
    'flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-start text-sm wrap-anywhere no-underline outline-none data-highlighted:bg-clinic-soft data-highlighted:text-clinic-accent data-disabled:cursor-wait data-disabled:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0';

export function DropdownMenuGroup(props: Menu.Group.Props) {
    return <Menu.Group data-slot="dropdown-menu-group" {...props} />;
}

export function DropdownMenuLabel(props: Omit<Menu.GroupLabel.Props, 'className'>) {
    return (
        <Menu.GroupLabel data-slot="dropdown-menu-label" className="mb-1 border-b border-clinic-line p-2" {...props} />
    );
}

export function DropdownMenuItem(props: Omit<Menu.Item.Props, 'className'>) {
    return <Menu.Item data-slot="dropdown-menu-item" className={itemStyle} {...props} />;
}

export function DropdownMenuLink({ children, ...props }: ComponentProps<typeof Link>) {
    return (
        <Menu.LinkItem data-slot="dropdown-menu-item" className={itemStyle} render={<Link {...props} />}>
            {children}
        </Menu.LinkItem>
    );
}

export function DropdownMenuFormItem({
    action,
    fields,
    confirmation,
    errorField,
    children,
}: {
    action: string;
    fields?: Record<string, string>;
    confirmation?: string;
    errorField?: string;
    children: ReactNode;
}) {
    const close = useContext(CloseMenu);
    return (
        <Form
            action={action}
            method="post"
            transform={fields ? () => fields : undefined}
            onBefore={() => !confirmation || window.confirm(confirmation)}
            onSuccess={close}
        >
            {({ processing, submit, errors }) => (
                <>
                    <Menu.Item
                        data-slot="dropdown-menu-item"
                        className={itemStyle}
                        disabled={processing}
                        closeOnClick={false}
                        onClick={() => submit()}
                    >
                        {children}
                    </Menu.Item>
                    {errorField && errors[errorField] && (
                        <p className="px-3 py-2 text-sm text-clinic-error" role="alert">
                            {errors[errorField]}
                        </p>
                    )}
                </>
            )}
        </Form>
    );
}
