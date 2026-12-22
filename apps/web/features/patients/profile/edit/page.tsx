import { Form, Head, Link } from '@inertiajs/react';
import { useState } from 'react';
import { ClinicShell } from '../../../../platform/clinic-shell';
import { Field } from '../../onboarding/fields';
import { PatientBreadcrumb, type PatientIdentity } from '../dashboard';

interface Props {
    patient: PatientIdentity;
    phone: string | null;
    email: string | null;
    version: number;
    today: string;
}

export default function EditPatient({ patient, phone, email, version, today }: Props) {
    const profile = `/patients/${patient.id}`;
    const [editingVersion] = useState(version);
    return (
        <ClinicShell active="patients">
            <Head title="Edit patient details" />
            <PatientBreadcrumb patient={patient} current="Edit details" />
            <header className="clinic-heading">
                <h1>Edit patient details</h1>
                <p>
                    {patient.firstName} {patient.lastName} · Patient #{patient.id}
                </p>
            </header>
            <section className="clinic-card patient-profile-form" aria-labelledby="demographics-title">
                <h2 id="demographics-title">Identity and contact details</h2>
                <Form action={profile} method="patch">
                    {({ errors, processing }) => (
                        <>
                            <input type="hidden" name="version" value={editingVersion} />
                            <div className="onboarding-fields">
                                <Field
                                    name="firstName"
                                    label="First name"
                                    defaultValue={patient.firstName}
                                    required
                                    maxLength={100}
                                    error={errors.firstName}
                                />
                                <Field
                                    name="lastName"
                                    label="Last name"
                                    defaultValue={patient.lastName}
                                    required
                                    maxLength={100}
                                    error={errors.lastName}
                                />
                                <Field
                                    name="birthDate"
                                    label="Date of birth"
                                    type="date"
                                    defaultValue={patient.birthDate}
                                    required
                                    min="0001-01-01"
                                    max={today}
                                    error={errors.birthDate}
                                />
                                <Field
                                    name="phone"
                                    label="Phone (optional)"
                                    type="tel"
                                    defaultValue={phone ?? ''}
                                    maxLength={40}
                                    error={errors.phone}
                                />
                                <Field
                                    name="email"
                                    label="Email (optional)"
                                    type="email"
                                    defaultValue={email ?? ''}
                                    maxLength={254}
                                    error={errors.email}
                                />
                            </div>
                            {errors.version && (
                                <p role="alert" className="clinic-error">
                                    {errors.version}{' '}
                                    <Link href={`${profile}/edit`} className="patient-text-link">
                                        Reload current details
                                    </Link>
                                </p>
                            )}
                            <div className="clinic-actions">
                                <button
                                    type="submit"
                                    className="clinic-button"
                                    disabled={processing || Boolean(errors.version)}
                                >
                                    Save changes
                                </button>
                                <Link className="clinic-button clinic-secondary" href={profile}>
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
