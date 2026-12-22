import { useState, type ComponentProps } from 'react';

type FieldErrors = Record<string, string | undefined>;

export function Field({
    name,
    label,
    error,
    ...attributes
}: ComponentProps<'input'> & { name: string; label: string; error?: string }) {
    return (
        <div className="clinic-field">
            <label htmlFor={name}>{label}</label>
            <input
                {...attributes}
                id={name}
                name={name}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${name}-error` : undefined}
            />
            <FieldError name={name} error={error} />
        </div>
    );
}

const policyholderOptions = [
    { value: 'self', label: 'Patient (self)' },
    { value: 'partner', label: 'Spouse or partner' },
    { value: 'parent', label: 'Parent or guardian' },
    { value: 'other', label: 'Other' },
];

const referralOptions = [
    { value: 'clinician', label: 'Clinician or practice' },
    { value: 'self', label: 'Self-referred' },
    { value: 'other', label: 'Other' },
];

export function policyholderLabel(value: string) {
    return policyholderOptions.find((option) => option.value === value)?.label ?? value;
}

export function referralSourceLabel(value: string) {
    return referralOptions.find((option) => option.value === value)?.label ?? value;
}

type CoverageDefaults = {
    provider: string;
    plan: string | null;
    memberId: string;
    relationship: string;
    policyholder: string | null;
};

export function CoverageFields({ errors, values }: { errors: FieldErrors; values?: CoverageDefaults }) {
    const [relationship, setRelationship] = useState(values?.relationship ?? '');
    return (
        <div className="onboarding-fields">
            <Field
                name="insuranceProvider"
                label="Insurance provider"
                maxLength={120}
                defaultValue={values?.provider}
                error={errors.insuranceProvider}
            />
            <Field
                name="insurancePlan"
                label="Plan (optional)"
                maxLength={120}
                defaultValue={values?.plan ?? ''}
                error={errors.insurancePlan}
            />
            <Field
                name="insuranceMemberId"
                label="Member ID"
                maxLength={80}
                defaultValue={values?.memberId}
                error={errors.insuranceMemberId}
            />
            <SelectField
                name="insuranceRelationship"
                label="Policyholder relationship"
                options={policyholderOptions}
                initial={values?.relationship}
                onChange={setRelationship}
                error={errors.insuranceRelationship}
            />
            {relationship && relationship !== 'self' && (
                <Field
                    name="insurancePolicyholder"
                    label="Policyholder’s full name"
                    maxLength={120}
                    defaultValue={values?.policyholder ?? ''}
                    error={errors.insurancePolicyholder}
                />
            )}
        </div>
    );
}

type ReferralDefaults = { source: string; referrer: string | null; date: string | null; reason?: string };

export function ReferralFields({
    errors,
    today,
    values,
}: {
    errors: FieldErrors;
    today: string;
    values?: ReferralDefaults;
}) {
    return (
        <div className="onboarding-fields">
            <SelectField
                name="referralSource"
                label="Referral source"
                options={referralOptions}
                initial={values?.source}
                error={errors.referralSource}
            />
            <Field
                name="referralReferrer"
                label="Referring clinician or practice"
                maxLength={140}
                defaultValue={values?.referrer ?? ''}
                error={errors.referralReferrer}
            />
            <Field
                name="referralDate"
                label="Referral date (optional)"
                type="date"
                min="0001-01-01"
                max={today}
                defaultValue={values?.date ?? ''}
                error={errors.referralDate}
            />
            <div className="clinic-field intake-full-field">
                <label htmlFor="referralReason">Reason for referral (optional)</label>
                <textarea
                    id="referralReason"
                    name="referralReason"
                    rows={3}
                    maxLength={1000}
                    defaultValue={values?.reason ?? ''}
                    aria-invalid={Boolean(errors.referralReason)}
                    aria-describedby={
                        errors.referralReason ? 'referralReason-help referralReason-error' : 'referralReason-help'
                    }
                />
                <p id="referralReason-help" className="clinic-muted">
                    Saved notes are visible only to clinicians.
                </p>
                <FieldError name="referralReason" error={errors.referralReason} />
            </div>
        </div>
    );
}

function SelectField({
    name,
    label,
    options,
    error,
    onChange,
    initial = '',
}: {
    name: string;
    label: string;
    options: { value: string; label: string }[];
    error?: string;
    onChange?: (value: string) => void;
    initial?: string;
}) {
    return (
        <div className="clinic-field">
            <label htmlFor={name}>{label}</label>
            <select
                name={name}
                id={name}
                defaultValue={initial}
                onChange={(event) => onChange?.(event.target.value)}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${name}-error` : undefined}
            >
                <option value="">Select an option</option>
                {options.map(({ value, label }) => (
                    <option key={value} value={value}>
                        {label}
                    </option>
                ))}
            </select>
            <FieldError name={name} error={error} />
        </div>
    );
}

function FieldError({ name, error }: { name: string; error?: string }) {
    return error ? (
        <p className="clinic-error" id={`${name}-error`}>
            {error}
        </p>
    ) : null;
}
