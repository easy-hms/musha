import { eyes } from './exam-data';
import {
    binocularFields,
    ocularFields,
    type BinocularDraft,
    type BinocularField,
    type OcularDraft,
} from './health-data';

type FieldErrors = Record<string, string | undefined>;

export function BinocularFields({
    vision,
    errors,
    onChange,
}: {
    vision: BinocularDraft;
    errors: FieldErrors;
    onChange: (name: BinocularField, value: string) => void;
}) {
    return (
        <div className="exam-eye-grid exam-binocular-grid">
            {binocularFields.map((field) => {
                const { name, label } = field;
                return (
                    <HealthField
                        key={name}
                        id={`binocular-${name}`}
                        label={label}
                        value={vision[name]}
                        hint={'hint' in field ? field.hint : undefined}
                        multiline={name === 'notes'}
                        maxLength={name === 'notes' ? 2000 : 200}
                        error={errors[`binocular.${name}`]}
                        onChange={(value) => onChange(name, value)}
                    />
                );
            })}
        </div>
    );
}

export function OcularFields({
    findings,
    errors,
    onChange,
}: {
    findings: OcularDraft[];
    errors: FieldErrors;
    onChange: (index: number, update: Partial<OcularDraft>) => void;
}) {
    return (
        <div className="exam-eye-grid">
            {findings.map((finding, index) => {
                const checkboxID = `ocular-${finding.eye}-status`;
                const statusError = errors[`ocular.${index}.notExamined`];
                return (
                    <fieldset key={finding.eye} className="exam-eye">
                        <legend>{eyes.find(({ value }) => value === finding.eye)?.label}</legend>
                        <label className="exam-measure-status" htmlFor={checkboxID}>
                            <input
                                id={checkboxID}
                                type="checkbox"
                                checked={finding.notExamined}
                                onChange={(event) => onChange(index, { notExamined: event.target.checked })}
                                aria-invalid={Boolean(statusError)}
                                aria-describedby={statusError ? `${checkboxID}-error` : undefined}
                            />
                            Not examined
                        </label>
                        {statusError && (
                            <p className="clinic-error" id={`${checkboxID}-error`}>
                                {statusError}
                            </p>
                        )}
                        {finding.notExamined && ocularFields.some(({ name }) => finding[name].trim()) && (
                            <p className="clinic-muted">Entered findings for this eye will not be saved.</p>
                        )}
                        {ocularFields.map(({ name, label }) => {
                            const multiline = name === 'anterior' || name === 'opticNerve' || name === 'retina';
                            return (
                                <HealthField
                                    key={name}
                                    id={`ocular-${finding.eye}-${name}`}
                                    label={label}
                                    value={finding[name]}
                                    multiline={multiline}
                                    disabled={finding.notExamined}
                                    type={name === 'iopTime' ? 'time' : 'text'}
                                    decimal={name === 'iop'}
                                    maxLength={multiline ? 2000 : name === 'iopMethod' ? 100 : 6}
                                    error={errors[`ocular.${index}.${name}`]}
                                    onChange={(value) => onChange(index, { [name]: value })}
                                />
                            );
                        })}
                    </fieldset>
                );
            })}
        </div>
    );
}

function HealthField({
    id,
    label,
    value,
    error,
    hint,
    disabled,
    multiline,
    decimal,
    type,
    maxLength,
    onChange,
}: {
    id: string;
    label: string;
    value: string;
    error?: string;
    hint?: string;
    disabled?: boolean;
    multiline?: boolean;
    decimal?: boolean;
    type?: 'text' | 'time';
    maxLength: number;
    onChange: (value: string) => void;
}) {
    const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
    const properties = {
        id,
        value,
        disabled,
        maxLength,
        'aria-invalid': Boolean(error),
        'aria-describedby': describedBy,
    };
    return (
        <div className="clinic-field">
            <label htmlFor={id}>{label}</label>
            {multiline ? (
                <textarea {...properties} rows={2} onChange={(event) => onChange(event.target.value)} />
            ) : (
                <input
                    {...properties}
                    type={type ?? 'text'}
                    inputMode={decimal ? 'decimal' : undefined}
                    onChange={(event) => onChange(event.target.value)}
                />
            )}
            {hint && (
                <p id={`${id}-hint`} className="clinic-muted">
                    {hint}
                </p>
            )}
            {error && (
                <p id={`${id}-error`} className="clinic-error">
                    {error}
                </p>
            )}
        </div>
    );
}
