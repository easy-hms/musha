import type { ReactNode } from 'react';

const tabs = [
    { id: 'identity', label: 'Identity & contact' },
    { id: 'insurance', label: 'Insurance' },
    { id: 'referral', label: 'Referrals' },
] as const;

export type IntakeTab = (typeof tabs)[number]['id'];

export function IntakeTabs({ active, onChange }: { active: IntakeTab; onChange: (tab: IntakeTab) => void }) {
    return (
        <div className="intake-tabs" role="tablist" aria-label="Registration sections">
            {tabs.map(({ id, label }, index) => (
                <button
                    key={id}
                    type="button"
                    className="intake-tab"
                    id={`intake-tab-${id}`}
                    role="tab"
                    aria-selected={active === id}
                    aria-controls={`intake-panel-${id}`}
                    tabIndex={active === id ? 0 : -1}
                    onClick={() => onChange(id)}
                    onKeyDown={(event) => {
                        let next: number;
                        switch (event.key) {
                            case 'ArrowRight':
                                next = (index + 1) % tabs.length;
                                break;
                            case 'ArrowLeft':
                                next = (index + tabs.length - 1) % tabs.length;
                                break;
                            case 'Home':
                                next = 0;
                                break;
                            case 'End':
                                next = tabs.length - 1;
                                break;
                            default:
                                return;
                        }
                        event.preventDefault();
                        const nextTab = tabs[next].id;
                        onChange(nextTab);
                        document.getElementById(`intake-tab-${nextTab}`)?.focus();
                    }}
                >
                    {label}
                    {id !== 'identity' && <span className="onboarding-optional">Optional</span>}
                </button>
            ))}
        </div>
    );
}

export function IntakePanel({ tab, active, children }: { tab: IntakeTab; active: IntakeTab; children: ReactNode }) {
    return (
        <div role="tabpanel" id={`intake-panel-${tab}`} aria-labelledby={`intake-tab-${tab}`} hidden={tab !== active}>
            {children}
        </div>
    );
}
