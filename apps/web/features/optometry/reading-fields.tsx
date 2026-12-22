import { acuityFields, eyes, hasMeasurement, readingKinds, refractionFields, type DraftReading } from './exam-data';
import { ExamDisclosure } from './exam-disclosure';

export function ReadingFields({
    readings,
    errors,
    onChange,
}: {
    readings: DraftReading[];
    errors: Record<string, string | undefined>;
    onChange: (index: number, update: Partial<DraftReading>) => void;
}) {
    return readingKinds.map(({ value: kind, label }) => {
        const fields = kind === 'unaided' ? acuityFields : [...refractionFields, ...acuityFields];
        return (
            <ExamDisclosure
                key={kind}
                title={label}
                recorded={readings.some(
                    (reading) => reading.kind === kind && (reading.notMeasured || hasMeasurement(reading)),
                )}
            >
                <div className="exam-eye-grid">
                    {readings.map((reading, index) => {
                        if (reading.kind !== kind) return null;
                        const eyeLabel = eyes.find(({ value }) => value === reading.eye)?.label;
                        const statusID = `reading-${index}-status`;
                        const statusError = errors[`readings.${index}.notMeasured`];
                        return (
                            <fieldset className="exam-eye" key={reading.eye}>
                                <legend>{eyeLabel}</legend>
                                <label className="exam-measure-status" htmlFor={statusID}>
                                    <input
                                        id={statusID}
                                        type="checkbox"
                                        checked={reading.notMeasured}
                                        onChange={(event) => onChange(index, { notMeasured: event.target.checked })}
                                        aria-invalid={Boolean(statusError)}
                                        aria-describedby={statusError ? `${statusID}-error` : undefined}
                                    />
                                    Not measured
                                </label>
                                {statusError && (
                                    <p className="clinic-error" id={`${statusID}-error`}>
                                        {statusError}
                                    </p>
                                )}
                                {reading.notMeasured && hasMeasurement(reading) && (
                                    <p className="clinic-muted">Entered values for this eye will not be saved.</p>
                                )}
                                <div className="exam-reading-grid">
                                    {fields.map(({ name, label }) => {
                                        const id = `reading-${index}-${name}`;
                                        const error = errors[`readings.${index}.${name}`];
                                        const isAcuity = name === 'distanceAcuity' || name === 'nearAcuity';
                                        return (
                                            <div key={name} className="clinic-field">
                                                <label htmlFor={id}>{label}</label>
                                                <input
                                                    id={id}
                                                    name={`readings[${index}][${name}]`}
                                                    value={reading[name]}
                                                    disabled={reading.notMeasured}
                                                    type={name === 'axis' ? 'number' : 'text'}
                                                    inputMode={
                                                        isAcuity ? 'text' : name === 'axis' ? 'numeric' : 'decimal'
                                                    }
                                                    min={name === 'axis' ? 0 : undefined}
                                                    max={name === 'axis' ? 180 : undefined}
                                                    maxLength={isAcuity ? 30 : 7}
                                                    onChange={(event) =>
                                                        onChange(index, { [name]: event.target.value })
                                                    }
                                                    aria-invalid={Boolean(error)}
                                                    aria-describedby={error ? `${id}-error` : undefined}
                                                />
                                                {error && (
                                                    <p className="clinic-error" id={`${id}-error`}>
                                                        {error}
                                                    </p>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </fieldset>
                        );
                    })}
                </div>
            </ExamDisclosure>
        );
    });
}
