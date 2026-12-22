import type { ReactNode, Ref } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../platform/ui/tabs';

const tabs = [
    { id: 'identity', label: 'Identity & contact' },
    { id: 'insurance', label: 'Insurance' },
    { id: 'referral', label: 'Referrals' },
] as const;

export type IntakeTab = (typeof tabs)[number]['id'];

export function IntakeTabs({
    active,
    onChange,
    identityRef,
    children,
}: {
    active: IntakeTab;
    onChange: (tab: IntakeTab) => void;
    identityRef: Ref<HTMLButtonElement>;
    children: ReactNode;
}) {
    return (
        <Tabs
            className="clinic-stack"
            value={active}
            onValueChange={(value) => {
                const tab = tabs.find(({ id }) => id === value);
                if (tab) onChange(tab.id);
            }}
        >
            <TabsList aria-label="Registration sections" activateOnFocus>
                {tabs.map(({ id, label }) => (
                    <TabsTrigger key={id} value={id} ref={id === 'identity' ? identityRef : undefined}>
                        {label}
                        {id !== 'identity' && <span className="onboarding-optional">Optional</span>}
                    </TabsTrigger>
                ))}
            </TabsList>
            {children}
        </Tabs>
    );
}

export function IntakePanel({ tab, children }: { tab: IntakeTab; children: ReactNode }) {
    return (
        <TabsContent data-intake-panel={tab} value={tab} keepMounted>
            {children}
        </TabsContent>
    );
}
