import { Form, Head, Link } from '@inertiajs/react';
import { ClinicShell } from '../../../../platform/clinic-shell';
import { Field } from '../../onboarding/fields';
import { ActivityTime, PatientBreadcrumb, type PatientIdentity } from '../dashboard';

interface Props {
    patient: PatientIdentity;
    clinicNow: string;
    clinicTimezone: string;
    appointmentId?: number;
    originalStartsAt?: string;
    recall?: { examId: number; date: string };
}

export default function ScheduleAppointment({
    patient,
    clinicNow,
    clinicTimezone,
    appointmentId,
    originalStartsAt,
    recall,
}: Props) {
    const profile = `/patients/${patient.id}`;
    const title = appointmentId
        ? 'Reschedule appointment'
        : recall
          ? 'Book recall appointment'
          : 'Schedule appointment';
    const action = appointmentId
        ? `${profile}/appointments/${appointmentId}/reschedule`
        : recall
          ? `${profile}/recalls/${recall.examId}/booking`
          : `${profile}/appointments`;
    return (
        <ClinicShell active="patients">
            <Head title={title} />
            <PatientBreadcrumb patient={patient} current={title} />
            <header className="clinic-heading">
                <h1>{title}</h1>
                <p>
                    {patient.firstName} {patient.lastName} · Patient #{patient.id}
                </p>
            </header>
            <section className="clinic-card patient-profile-form" aria-labelledby="schedule-title">
                <h2 id="schedule-title">Appointment details</h2>
                <p className="clinic-muted">
                    Use the clinic’s local time ({clinicTimezone}). Booking does not check the patient in.
                </p>
                {originalStartsAt && (
                    <p>
                        Original appointment: <ActivityTime value={originalStartsAt} />
                    </p>
                )}
                {recall && (
                    <p>
                        Recommended recall date: <time dateTime={recall.date}>{recall.date}</time>
                    </p>
                )}
                <Form action={action} method="post" className="clinic-stack" aria-labelledby="schedule-title">
                    {({ errors, processing }) => (
                        <>
                            <Field
                                name="startsAt"
                                label="Date and time"
                                type="datetime-local"
                                min={clinicNow}
                                required
                                error={errors.startsAt}
                            />
                            <div className="clinic-actions">
                                <button type="submit" className="clinic-button" disabled={processing}>
                                    {title}
                                </button>
                                <Link
                                    className="clinic-button clinic-secondary"
                                    href={appointmentId || recall ? `${profile}/appointments` : profile}
                                >
                                    Cancel
                                </Link>
                            </div>
                        </>
                    )}
                </Form>
            </section>
        </ClinicShell>
    );
}
