import { useId } from 'react';
import './fitting.css';

const eyes = [
    ['right', 'Right eye (OD)'],
    ['left', 'Left eye (OS)'],
] as const;
const measurements = [
    ['pd', 'Monocular PD (mm)'],
    ['segmentHeight', 'Segment height (mm)'],
    ['opticalCentre', 'Optical centre height (mm)'],
    ['prism', 'Prism (Δ)'],
] as const;
const finishes = [
    ['tint', 'Tint'],
    ['coating', 'Coating'],
] as const;
const bases = { in: 'Base in', out: 'Base out', up: 'Base up', down: 'Base down' };
type EyeReading = Partial<Record<(typeof measurements)[number][0], string>> & { prismBase?: keyof typeof bases };
export type Fitting = Partial<
    Record<(typeof eyes)[number][0], EyeReading> & Record<(typeof finishes)[number][0], string>
>;

export function FittingFields({ fitting, errors }: { fitting: Fitting | null; errors: Record<string, string> }) {
    const prefix = useId();
    function error(path: string) {
        return errors[`fitting.${path}`];
    }
    return (
        <details
            className="fitting-details"
            open={Object.keys(errors).some((key) => key.startsWith('fitting.')) || undefined}
        >
            <summary>
                Fitting &amp; lens finishes <small>Optional</small>
            </summary>
            <p className="clinic-muted">
                Record monocular measurements. Tint may add the surcharge shown for the package; coating is an
                instruction only.
            </p>
            <div className="fitting-grid">
                {eyes.map(([eye, label]) => (
                    <fieldset key={eye} className="clinic-stack">
                        <legend>{label}</legend>
                        {measurements.map(([name, title]) => {
                            const id = `${prefix}-${eye}-${name}`;
                            const message = error(`${eye}.${name}`);
                            return (
                                <div className="clinic-field" key={name}>
                                    <label htmlFor={id}>{title}</label>
                                    <input
                                        id={id}
                                        name={`fitting[${eye}][${name}]`}
                                        inputMode="decimal"
                                        maxLength={5}
                                        defaultValue={fitting?.[eye]?.[name]}
                                        aria-invalid={Boolean(message)}
                                        aria-describedby={message ? `${id}-error` : undefined}
                                    />
                                    {message && (
                                        <p className="clinic-error" id={`${id}-error`}>
                                            {message}
                                        </p>
                                    )}
                                </div>
                            );
                        })}
                        <div className="clinic-field">
                            <label htmlFor={`${prefix}-${eye}-base`}>Prism base</label>
                            <select
                                id={`${prefix}-${eye}-base`}
                                name={`fitting[${eye}][prismBase]`}
                                defaultValue={fitting?.[eye]?.prismBase ?? ''}
                                aria-invalid={Boolean(error(`${eye}.prismBase`))}
                                aria-describedby={error(`${eye}.prismBase`) ? `${prefix}-${eye}-base-error` : undefined}
                            >
                                <option value="">Not recorded</option>
                                {Object.entries(bases).map(([value, label]) => (
                                    <option key={value} value={value}>
                                        {label}
                                    </option>
                                ))}
                            </select>
                            {error(`${eye}.prismBase`) && (
                                <p className="clinic-error" id={`${prefix}-${eye}-base-error`}>
                                    {error(`${eye}.prismBase`)}
                                </p>
                            )}
                        </div>
                    </fieldset>
                ))}
                {finishes.map(([name, label]) => (
                    <div className="clinic-field" key={name}>
                        <label htmlFor={`${prefix}-${name}`}>{label}</label>
                        <input
                            id={`${prefix}-${name}`}
                            name={`fitting[${name}]`}
                            maxLength={100}
                            defaultValue={fitting?.[name]}
                            aria-invalid={Boolean(error(name))}
                            aria-describedby={error(name) ? `${prefix}-${name}-error` : undefined}
                        />
                        {error(name) && (
                            <p className="clinic-error" id={`${prefix}-${name}-error`}>
                                {error(name)}
                            </p>
                        )}
                    </div>
                ))}
            </div>
        </details>
    );
}

export function FittingSummary({ fitting }: { fitting: Fitting | null }) {
    const rows = measurements.filter(([name]) => fitting?.right?.[name] || fitting?.left?.[name]);
    return (
        <section className="clinic-stack fitting-summary">
            <h3>Fitting &amp; lens finishes</h3>
            {!rows.length && !fitting?.tint && !fitting?.coating && <p className="clinic-muted">Not recorded.</p>}
            {rows.length > 0 && (
                <table className="fitting-table">
                    <caption className="sr-only">Fitting measurements by eye</caption>
                    <thead>
                        <tr>
                            <th scope="col">Measurement</th>
                            <th scope="col">OD</th>
                            <th scope="col">OS</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map(([name, label]) => (
                            <tr key={name}>
                                <th scope="row">{label}</th>
                                {eyes.map(([eye]) => {
                                    const values = fitting?.[eye];
                                    return (
                                        <td key={eye}>
                                            {values?.[name] || '—'}
                                            {name === 'prism' && values?.prismBase && (
                                                <small>{bases[values.prismBase]}</small>
                                            )}
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            {(fitting?.tint || fitting?.coating) && (
                <dl className="clinic-details">
                    {finishes.map(
                        ([name, label]) =>
                            fitting[name] && (
                                <div key={name}>
                                    <dt>{label}</dt>
                                    <dd>{fitting[name]}</dd>
                                </div>
                            ),
                    )}
                </dl>
            )}
        </section>
    );
}
