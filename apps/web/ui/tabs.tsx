import { Tabs as TabsPrimitive } from '@base-ui/react/tabs';

export function Tabs(props: TabsPrimitive.Root.Props) {
    return <TabsPrimitive.Root data-slot="tabs" {...props} />;
}

export function TabsList(props: Omit<TabsPrimitive.List.Props, 'className'>) {
    return (
        <TabsPrimitive.List
            data-slot="tabs-list"
            className="flex flex-wrap gap-1 border-b border-clinic-line"
            {...props}
        />
    );
}

export function TabsTrigger(props: Omit<TabsPrimitive.Tab.Props, 'className'>) {
    return (
        <TabsPrimitive.Tab
            data-slot="tabs-trigger"
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-t-lg border-b-2 border-transparent px-3 py-2 text-start text-sm font-semibold text-clinic-muted hover:text-clinic-accent data-active:border-clinic-accent data-active:bg-clinic-soft data-active:text-clinic-accent"
            {...props}
        />
    );
}

export function TabsContent(props: TabsPrimitive.Panel.Props) {
    return <TabsPrimitive.Panel data-slot="tabs-content" {...props} />;
}
