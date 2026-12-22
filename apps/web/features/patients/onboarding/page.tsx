import { Form, Head, Link } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { ClinicShell } from '../../../platform/clinic-shell';
import { CoverageFields, Field, ReferralFields } from './fields';
import { PossibleMatches, type Identity } from './matches';
import { cancelOnboarding, clearDirectoryEntry } from './navigation';
import { IntakePanel, IntakeTabs, type IntakeTab } from './tabs';
import './onboarding.css';

export default function PatientOnboarding({ today }: { today: string }) {
    const [identity, setIdentity] = useState<Identity>({ firstName: '', lastName: '', birthDate: '' });
    const [activeTab, setActiveTab] = useState<IntakeTab>('identity');
    const [coverageRevision, setCoverageRevision] = useState(0);
    const [referralRevision, setReferralRevision] = useState(0);
    const [validationFocus, setValidationFocus] = useState<{ tab: IntakeTab }>();
    const identityTab = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!validationFocus) return;
        const frame = requestAnimationFrame(() => {
            const panel = document.querySelector(`#registration-form [data-intake-panel="${validationFocus.tab}"]`);
            panel?.querySelector<HTMLElement>('[aria-invalid="true"], [data-form-error]')?.focus();
        });
        return () => cancelAnimationFrame(frame);
    }, [validationFocus]);

    function returnToIdentity() {
        setActiveTab('identity');
        identityTab.current?.focus();
    }

    function change(field: keyof Identity, value: string) {
        setIdentity((current) => ({ ...current, [field]: value }));
    }

    return (
        <ClinicShell active="patients">
            <Head title="Register a patient" />
            <nav className="clinic-breadcrumb" aria-label="Breadcrumb">
                <Link href="/patients">Patients</Link>
                <span aria-hidden="true">/</span>
                <span aria-current="page">New patient</span>
            </nav>
            <header className="clinic-heading">
                <p className="clinic-eyebrow">Patient intake</p>
                <h1>Register a patient</h1>
                <p>
                    Create a patient record, or register and check them in for today’s visit. Insurance and referrals
                    can be added later.
                </p>
            </header>
            <Form
                action="/patients"
                method="post"
                id="registration-form"
                className="clinic-stack onboarding-form"
                data-intake-tab={activeTab}
                autoComplete="off"
                noValidate
                onError={(errors) => {
                    const fields = Object.keys(errors);
                    const target = fields.some(
                        (field) => !field.startsWith('insurance') && !field.startsWith('referral'),
                    )
                        ? 'identity'
                        : fields.some((field) => field.startsWith('insurance'))
                          ? 'insurance'
                          : 'referral';
                    setActiveTab(target);
                    setValidationFocus({ tab: target });
                }}
                onSuccess={clearDirectoryEntry}
            >
                {({ errors, processing }) => (
                    <IntakeTabs active={activeTab} onChange={setActiveTab} identityRef={identityTab}>
                        <IntakePanel tab="identity">
                            <div className="onboarding-workspace">
                                <section
                                    className="clinic-card onboarding-card onboarding-identity"
                                    aria-labelledby="patient-identity-title"
                                >
                                    <header className="clinic-heading">
                                        <h2 id="patient-identity-title">Patient identity</h2>
                                        <p>
                                            All identity fields are required. Confirm them with the patient before
                                            saving.
                                        </p>
                                    </header>
                                    <div className="onboarding-fields">
                                        <Field
                                            name="firstName"
                                            label="First name"
                                            required
                                            maxLength={100}
                                            value={identity.firstName}
                                            onChange={(event) => change('firstName', event.target.value)}
                                            error={errors.firstName}
                                        />
                                        <Field
                                            name="lastName"
                                            label="Last name"
                                            required
                                            maxLength={100}
                                            value={identity.lastName}
                                            onChange={(event) => change('lastName', event.target.value)}
                                            error={errors.lastName}
                                        />
                                        <Field
                                            name="birthDate"
                                            label="Date of birth"
                                            type="date"
                                            required
                                            min="0001-01-01"
                                            max={today}
                                            value={identity.birthDate}
                                            onChange={(event) => change('birthDate', event.target.value)}
                                            error={errors.birthDate}
                                        />
                                    </div>
                                </section>
                                <PossibleMatches {...identity} />
                                <section
                                    className="clinic-card onboarding-card onboarding-contact"
                                    aria-labelledby="patient-contact-title"
                                >
                                    <header className="clinic-heading">
                                        <h2 id="patient-contact-title">
                                            Contact details <span className="onboarding-optional">Optional</span>
                                        </h2>
                                        <p>Add the patient’s preferred details if they want the clinic to follow up.</p>
                                    </header>
                                    <div className="onboarding-fields">
                                        <Field
                                            name="phone"
                                            label="Phone number"
                                            type="tel"
                                            maxLength={40}
                                            error={errors.phone}
                                        />
                                        <Field
                                            name="email"
                                            label="Email address"
                                            type="email"
                                            maxLength={254}
                                            error={errors.email}
                                        />
                                    </div>
                                </section>
                                <section
                                    className="clinic-card onboarding-review onboarding-next"
                                    aria-labelledby="intake-next-title"
                                >
                                    <h2 id="intake-next-title">What happens next?</h2>
                                    <dl className="clinic-details">
                                        <div>
                                            <dt>Register patient</dt>
                                            <dd>Save the patient record without starting a visit.</dd>
                                        </div>
                                        <div>
                                            <dt>Register and check in</dt>
                                            <dd>Save the record and add the patient to today’s visit queue.</dd>
                                        </div>
                                    </dl>
                                </section>
                            </div>
                        </IntakePanel>
                        <IntakePanel tab="insurance">
                            <section
                                className="clinic-card onboarding-card intake-optional-card"
                                aria-labelledby="intake-insurance-title"
                            >
                                <header className="clinic-heading">
                                    <h2 id="intake-insurance-title">Insurance coverage</h2>
                                    <p>
                                        Record coverage if the patient has it available. This does not verify
                                        eligibility or submit a claim.
                                    </p>
                                </header>
                                <CoverageFields key={coverageRevision} errors={errors} />
                                <button
                                    className="clinic-button clinic-secondary"
                                    type="button"
                                    onClick={() => {
                                        setCoverageRevision((revision) => revision + 1);
                                        returnToIdentity();
                                    }}
                                >
                                    Skip insurance for now
                                </button>
                            </section>
                        </IntakePanel>
                        <IntakePanel tab="referral">
                            <section
                                className="clinic-card onboarding-card intake-optional-card"
                                aria-labelledby="intake-referral-title"
                            >
                                <header className="clinic-heading">
                                    <h2 id="intake-referral-title">Referral details</h2>
                                    <p>
                                        Record where the referral came from. Clinicians can attach private documents
                                        from the patient profile after registration.
                                    </p>
                                </header>
                                <ReferralFields key={referralRevision} errors={errors} today={today} />
                                <button
                                    className="clinic-button clinic-secondary"
                                    type="button"
                                    onClick={() => {
                                        setReferralRevision((revision) => revision + 1);
                                        returnToIdentity();
                                    }}
                                >
                                    Skip referral for now
                                </button>
                            </section>
                        </IntakePanel>
                        <div className="onboarding-actions-frame">
                            <footer className="clinic-card onboarding-actions">
                                <button
                                    type="button"
                                    className="clinic-button clinic-secondary"
                                    onClick={cancelOnboarding}
                                    disabled={processing}
                                >
                                    Cancel
                                </button>
                                <div className="clinic-actions">
                                    <button
                                        type="submit"
                                        name="intent"
                                        value="register"
                                        className="clinic-button clinic-secondary"
                                        disabled={processing}
                                    >
                                        Register patient
                                    </button>
                                    <button
                                        type="submit"
                                        name="intent"
                                        value="check_in"
                                        className="clinic-button"
                                        disabled={processing}
                                    >
                                        {processing ? 'Saving…' : 'Register and check in'}
                                    </button>
                                </div>
                            </footer>
                        </div>
                    </IntakeTabs>
                )}
            </Form>
        </ClinicShell>
    );
}
