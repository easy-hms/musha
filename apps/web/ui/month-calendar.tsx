import { Link } from '@inertiajs/react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import './month-calendar.css';

const display = { timeZone: 'UTC', calendar: 'gregory' } as const;
const monthFormat = new Intl.DateTimeFormat(undefined, { ...display, month: 'long', year: 'numeric' });
const dayFormat = new Intl.DateTimeFormat(undefined, { ...display, dateStyle: 'full' });
const weekday = new Intl.DateTimeFormat(undefined, { ...display, weekday: 'short' });
const fullWeekday = new Intl.DateTimeFormat(undefined, { ...display, weekday: 'long' });
const weekdays = Array.from({ length: 7 }, (_, index) => new Date(Date.UTC(2024, 0, index + 1)));

function shiftedMonth(first: Date, offset: number) {
    const date = new Date(first);
    date.setUTCMonth(date.getUTCMonth() + offset);
    return date;
}

export function MonthCalendar({
    selected,
    today,
    counts,
    hrefForDay,
    footer,
}: {
    selected: string;
    today: string;
    counts: Readonly<Record<string, number>>;
    hrefForDay: (day: string) => string;
    footer?: ReactNode;
}) {
    const label = useId();
    const grid = useRef<HTMLTableElement>(null);
    const restoreFocus = useRef(false);
    const [cursor, setCursor] = useState({ selection: selected, day: selected });
    const focusedDay = cursor.selection === selected ? cursor.day : selected;
    const month = selected.slice(0, 7);
    const first = new Date(`${month}-01T00:00:00Z`);
    const offset = (first.getUTCDay() + 6) % 7;
    const last = shiftedMonth(first, 1);
    last.setUTCDate(0);
    const dates = Array.from(
        { length: last.getUTCDate() },
        (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`,
    );
    const weekCount = Math.ceil((offset + dates.length) / 7);
    const weeks = Array.from({ length: weekCount }, (_, row) =>
        Array.from({ length: 7 }, (_, column) => dates[row * 7 + column - offset]),
    );

    useEffect(() => {
        if (!restoreFocus.current) return;
        restoreFocus.current = false;
        grid.current
            ?.querySelector<HTMLAnchorElement>(`[data-calendar-day="${selected}"]`)
            ?.focus({ preventScroll: true });
    }, [selected]);

    function moveFocus(event: KeyboardEvent<HTMLElement>, date: string) {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const index = Number(date.slice(-2)) - 1;
        const column = (index + offset) % 7;
        const direction = getComputedStyle(event.currentTarget).direction === 'rtl' ? -1 : 1;
        const deltas: Record<string, number> = {
            ArrowLeft: -direction,
            ArrowRight: direction,
            ArrowUp: -7,
            ArrowDown: 7,
            Home: -Math.min(column, index),
            End: Math.min(6 - column, dates.length - 1 - index),
        };
        const next = dates[index + deltas[event.key]];
        if (!next) return;
        event.preventDefault();
        grid.current?.querySelector<HTMLAnchorElement>(`[data-calendar-day="${next}"]`)?.focus();
    }

    const previous = shiftedMonth(first, -1);
    const next = shiftedMonth(first, 1);

    return (
        <section className="clinic-card clinic-stack month-calendar" aria-labelledby={label}>
            <div className="month-calendar-heading">
                <h2 id={label}>{monthFormat.format(first)}</h2>
                <div className="month-calendar-controls">
                    {previous.getUTCFullYear() >= 1 && (
                        <Link
                            className="month-calendar-arrow"
                            aria-label="Previous month"
                            href={hrefForDay(previous.toISOString().slice(0, 10))}
                            preserveScroll
                        >
                            <span aria-hidden="true">‹</span>
                        </Link>
                    )}
                    {next.getUTCFullYear() <= 9999 && (
                        <Link
                            className="month-calendar-arrow"
                            aria-label="Next month"
                            href={hrefForDay(next.toISOString().slice(0, 10))}
                            preserveScroll
                        >
                            <span aria-hidden="true">›</span>
                        </Link>
                    )}
                </div>
            </div>
            <table
                className="month-calendar-grid"
                role="grid"
                ref={grid}
                aria-labelledby={label}
                aria-describedby={`${label}-help`}
            >
                <thead>
                    <tr>
                        {weekdays.map((date) => (
                            <th scope="col" key={date.getUTCDay()} aria-label={fullWeekday.format(date)}>
                                {weekday.format(date)}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {weeks.map((week, row) => (
                        <tr key={row}>
                            {week.map((date, column) => {
                                if (!date) return <td key={column} />;
                                const count = counts[date] ?? 0;
                                const name = dayFormat.format(new Date(`${date}T00:00:00Z`));
                                return (
                                    <td key={column} aria-selected={date === selected}>
                                        <Link
                                            href={hrefForDay(date)}
                                            preserveScroll
                                            preserveState
                                            className="month-calendar-day"
                                            data-calendar-day={date}
                                            tabIndex={date === focusedDay ? 0 : -1}
                                            aria-current={date === today ? 'date' : undefined}
                                            aria-label={`${name}, ${count} ${count === 1 ? 'active booking' : 'active bookings'}`}
                                            onFocus={() => setCursor({ selection: selected, day: date })}
                                            onKeyDown={(event) => moveFocus(event, date)}
                                            onClick={(event) => {
                                                restoreFocus.current = event.detail === 0 && date !== selected;
                                            }}
                                        >
                                            <time dateTime={date}>{Number(date.slice(-2))}</time>
                                            {count > 0 && (
                                                <span className="month-calendar-count" aria-hidden="true">
                                                    {count > 99 ? '99+' : count}
                                                </span>
                                            )}
                                        </Link>
                                    </td>
                                );
                            })}
                        </tr>
                    ))}
                </tbody>
            </table>
            <p className="clinic-muted month-calendar-help" id={`${label}-help`}>
                <span className="month-calendar-count" aria-hidden="true">
                    1
                </span>
                <span>
                    Scheduled or checked-in bookings.
                    <span className="sr-only"> Use arrow keys to move between dates and Enter to open a day.</span>
                </span>
            </p>
            {footer}
        </section>
    );
}
