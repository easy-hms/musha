import { Form, Head } from '@inertiajs/react';
import { Fragment, useState } from 'react';
import { Brand, focusFormError } from '../../../ui/clinic-shell';
import { clearSetupToken, getSetupToken } from './launch-token';

const fields = [
    { name: 'clinicName', label: 'Clinic name', autocomplete: 'organization', limit: 100 },
    { name: 'name', label: 'Your full name', autocomplete: 'name', limit: 120 },
    { name: 'email', label: 'Email address', autocomplete: 'username', type: 'email', limit: 254 },
    {
        name: 'password',
        label: 'Password',
        autocomplete: 'new-password',
        type: 'password',
        limit: 72,
    },
    {
        name: 'passwordConfirmation',
        label: 'Confirm password',
        autocomplete: 'new-password',
        type: 'password',
        limit: 72,
    },
] as const;

const timezoneField = { name: 'timezone', label: 'Clinic timezone' } as const;

function browserTimezone() {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function TimezoneField({ suggestion, message }: { suggestion: string; message?: string }) {
    const identifier = `setup-${timezoneField.name}`;
    const describedBy = [`${identifier}-hint`, message ? `${identifier}-error` : ''].filter(Boolean).join(' ');
    return (
        <div className="clinic-field">
            <label htmlFor={identifier}>{timezoneField.label}</label>
            <input
                id={identifier}
                name={timezoneField.name}
                list={`${identifier}-options`}
                defaultValue={suggestion}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={64}
                required
                aria-invalid={Boolean(message)}
                aria-describedby={describedBy}
            />
            <datalist id={`${identifier}-options`}>
                {Intl.supportedValuesOf('timeZone').map((zone) => (
                    <option key={zone} value={zone} />
                ))}
            </datalist>
            <p id={`${identifier}-hint`} className="clinic-muted">
                Where the clinic is, such as Africa/Harare. Appointments, day lists, and cash counts follow it.
            </p>
            {message && (
                <p id={`${identifier}-error`} className="clinic-error" tabIndex={-1} data-form-error>
                    {message}
                </p>
            )}
        </div>
    );
}

export default function ClinicSetup({
    staffSetup = false,
    staffRecovery = false,
    recoveryBlocked = false,
    hostTimezone = '',
}: {
    hostTimezone?: string;
    staffSetup?: boolean;
    staffRecovery?: boolean;
    recoveryBlocked?: boolean;
}) {
    const token = getSetupToken();
    const [submissionError, setSubmissionError] = useState('');
    const teamAccess = staffSetup || staffRecovery;
    const title = staffRecovery
        ? 'Reset your password'
        : staffSetup
          ? 'Set up your staff account'
          : 'Set up your clinic';

    return (
        <main className="clinic-login" id="main-content">
            <Head title={title} />
            <div className="clinic-login-panel">
                <Brand />
                <div className="clinic-login-artwork">
                    <img src="/clinic-sign-in.svg" alt="" width={640} height={500} decoding="async" />
                </div>
                <div className="clinic-login-caption">
                    <p className="clinic-eyebrow">{teamAccess ? 'Team access' : 'First launch'}</p>
                    <p>
                        {staffRecovery
                            ? 'Recover access to your clinic account.'
                            : staffSetup
                              ? 'Set your own password to join the clinic team.'
                              : 'Your clinic data stays on this computer.'}
                    </p>
                </div>
            </div>
            <div className="clinic-login-form-pane">
                <section
                    className="clinic-login-content"
                    aria-labelledby="setup-title"
                    onInvalidCapture={({ target }) => {
                        if (!(target instanceof HTMLInputElement)) return;
                        const field = [...fields, timezoneField].find(({ name }) => name === target.name);
                        if (!field) return;
                        setSubmissionError((current) => current || `${field.label}: ${target.validationMessage}`);
                    }}
                    onInput={() => setSubmissionError('')}
                >
                    <div className="clinic-login-mobile-brand">
                        <Brand />
                    </div>
                    <header className="clinic-login-heading">
                        <p className="clinic-eyebrow">
                            {staffRecovery ? 'Account recovery' : staffSetup ? 'Staff setup' : 'Clinic setup'}
                        </p>
                        <h1 id="setup-title">{title}</h1>
                        <p>
                            {staffRecovery
                                ? 'Choose a new password, then sign in again. Previous sessions will end.'
                                : staffSetup
                                  ? 'Choose a password for your clinic account.'
                                  : 'Create your administrator account. You can add your team on the next screen.'}
                        </p>
                    </header>
                    {recoveryBlocked ? (
                        <p className="clinic-muted">
                            Open the original reset link in a private browser window, where no one is signed in.
                        </p>
                    ) : token ? (
                        <Form
                            id="clinic-setup-form"
                            method="post"
                            action={staffRecovery ? '/staff/recover' : staffSetup ? '/staff/setup' : '/setup'}
                            className="clinic-stack"
                            transform={(data) => ({ ...data, setupToken: token })}
                            onStart={() => setSubmissionError('')}
                            onSuccess={() => clearSetupToken()}
                            onError={() => focusFormError('clinic-setup-form')}
                            onNetworkError={() => {
                                setSubmissionError(
                                    teamAccess
                                        ? 'Could not reach the clinic server. Connect to the clinic network and try again.'
                                        : 'Could not reach Easy HMS Musha. Open the desktop launcher and choose Open clinic to get a fresh setup page.',
                                );
                                return false;
                            }}
                            onHttpException={() => {
                                setSubmissionError(
                                    teamAccess
                                        ? 'Could not complete the request. Try again, or ask your clinic administrator for a new link.'
                                        : 'Setup could not be completed from this page. Choose Open clinic in the desktop launcher, then try again.',
                                );
                                return false;
                            }}
                        >
                            {({ errors, processing }) => (
                                <>
                                    {fields
                                        .filter(
                                            (field) => !teamAccess || ('type' in field && field.type === 'password'),
                                        )
                                        .map((field) => {
                                            const type = 'type' in field ? field.type : 'text';
                                            const identifier = `setup-${field.name}`;
                                            const message = errors[field.name];
                                            const hint = field.name === 'password' ? `${identifier}-hint` : '';
                                            const describedBy = [hint, message ? `${identifier}-error` : '']
                                                .filter(Boolean)
                                                .join(' ');
                                            return (
                                                <Fragment key={field.name}>
                                                    <div className="clinic-field">
                                                        <label htmlFor={identifier}>{field.label}</label>
                                                        <input
                                                            id={identifier}
                                                            name={field.name}
                                                            type={type}
                                                            autoComplete={field.autocomplete}
                                                            spellCheck={type === 'text'}
                                                            minLength={type === 'password' ? 12 : undefined}
                                                            maxLength={field.limit}
                                                            required
                                                            aria-invalid={Boolean(message)}
                                                            aria-describedby={describedBy || undefined}
                                                        />
                                                        {hint && (
                                                            <p id={hint} className="clinic-muted">
                                                                Use at least 12 characters.
                                                            </p>
                                                        )}
                                                        {message && (
                                                            <p
                                                                id={`${identifier}-error`}
                                                                className="clinic-error"
                                                                tabIndex={-1}
                                                                data-form-error
                                                            >
                                                                {message}
                                                            </p>
                                                        )}
                                                    </div>
                                                    {field.name === 'clinicName' && (
                                                        <TimezoneField
                                                            suggestion={hostTimezone || browserTimezone()}
                                                            message={errors.timezone}
                                                        />
                                                    )}
                                                </Fragment>
                                            );
                                        })}
                                    {(submissionError || errors.setupToken) && (
                                        <p className="clinic-error" role="alert">
                                            {submissionError || errors.setupToken}
                                        </p>
                                    )}
                                    <button type="submit" className="clinic-button" disabled={processing}>
                                        {processing
                                            ? 'Saving…'
                                            : staffRecovery
                                              ? 'Reset password'
                                              : staffSetup
                                                ? 'Activate my account'
                                                : 'Create clinic and continue'}
                                    </button>
                                </>
                            )}
                        </Form>
                    ) : (
                        <p className="clinic-muted">
                            {teamAccess ? (
                                `Open the full ${staffRecovery ? 'reset' : 'setup'} link shared by your clinic administrator.`
                            ) : (
                                <>
                                    Open Easy HMS Musha on this computer and choose <strong>Open clinic</strong> to
                                    continue setup.
                                </>
                            )}
                        </p>
                    )}
                </section>
            </div>
        </main>
    );
}
