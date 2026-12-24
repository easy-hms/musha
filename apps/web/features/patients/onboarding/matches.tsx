import { http, Link } from '@inertiajs/react';
import { useEffect, useState } from 'react';

export interface Identity {
    firstName: string;
    lastName: string;
    birthDate: string;
}

interface Match extends Identity {
    id: string;
    number: number;
}

export function PossibleMatches({ firstName, lastName, birthDate }: Identity) {
    const request =
        firstName.trim() && lastName.trim()
            ? JSON.stringify({
                  firstName: firstName.trim(),
                  lastName: lastName.trim(),
                  birthDate: birthDate || undefined,
              })
            : '';
    const [result, setResult] = useState<{ request: string; matches: Match[] | null }>();

    useEffect(() => {
        if (!request) return;
        const controller = new AbortController();
        const delay = window.setTimeout(() => {
            void http
                .getClient()
                .request({
                    method: 'post',
                    url: '/patients/matches',
                    data: JSON.parse(request) as unknown,
                    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
                    signal: controller.signal,
                })
                .then((response) => {
                    if (!controller.signal.aborted)
                        setResult({ request, matches: JSON.parse(response.data) as Match[] });
                })
                .catch(() => {
                    if (!controller.signal.aborted) setResult({ request, matches: null });
                });
        }, 250);
        return () => {
            window.clearTimeout(delay);
            controller.abort();
        };
    }, [request]);

    const matches = result?.request === request ? result.matches : undefined;
    const message = !request
        ? 'Enter the patient’s first and last name to look for an existing record.'
        : matches === undefined
          ? 'Checking for possible matches…'
          : matches === null
            ? 'Couldn’t check for matches. You can still review the directory before saving.'
            : matches.length
              ? 'Review these records before creating a new one.'
              : 'No records with the same name found.';

    return (
        <section
            className="clinic-card onboarding-review onboarding-match-card"
            aria-labelledby="possible-matches-title"
        >
            <h2 id="possible-matches-title">Possible matches</h2>
            <p className="clinic-muted" role="status">
                {message}
            </p>
            {matches && matches.length > 0 && (
                <ul className="onboarding-matches">
                    {matches.map((patient) => (
                        <li key={patient.id}>
                            <Link href={`/patients/${patient.id}`}>
                                View {patient.firstName} {patient.lastName} #{patient.number}
                            </Link>
                            <p className="clinic-muted">
                                Born <time dateTime={patient.birthDate}>{patient.birthDate}</time>
                            </p>
                            {birthDate && patient.birthDate === birthDate && (
                                <span className="clinic-badge">Same date of birth</span>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
