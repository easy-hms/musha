import { useId } from 'react';
import './progress.css';

export function Progress({
    label,
    value,
    max,
    description,
}: {
    label: string;
    value: number;
    max: number;
    description?: string;
}) {
    const id = useId();
    const valueText = `${value} of ${max}`;
    return (
        <div className="clinic-progress">
            <div className="clinic-progress-label">
                <label htmlFor={id}>{label}</label>
                <span aria-hidden="true">{valueText}</span>
            </div>
            <progress
                id={id}
                value={value}
                max={max}
                aria-valuetext={valueText}
                aria-describedby={description ? `${id}-description` : undefined}
            />
            {description && (
                <p className="clinic-muted" id={`${id}-description`}>
                    {description}
                </p>
            )}
        </div>
    );
}
