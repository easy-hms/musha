import { Form, Head, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Brand, focusFormError } from '../../ui/clinic-shell';

export default function SignIn() {
    const [showPassword, setShowPassword] = useState(false);
    const { notice } = usePage().flash;

    return (
        <main className="clinic-login" id="main-content">
            <Head title="Staff sign-in" />
            <div className="clinic-login-panel">
                <Brand />
                <div className="clinic-login-artwork">
                    <img src="/clinic-sign-in.svg" alt="" width={640} height={500} decoding="async" />
                </div>
                <div className="clinic-login-caption">
                    <p className="clinic-eyebrow">Optometry workspace</p>
                    <p>From patient check-in to a completed consultation.</p>
                </div>
            </div>
            <div className="clinic-login-form-pane">
                <section className="clinic-login-content" aria-labelledby="login-title">
                    <div className="clinic-login-mobile-brand">
                        <Brand />
                    </div>
                    <header className="clinic-login-heading">
                        <h1 id="login-title">Log in to your account</h1>
                        <p>Use your clinic email and password to sign in.</p>
                        <p>Forgot your password? Ask your clinic administrator for a private reset link.</p>
                    </header>
                    {typeof notice === 'string' && (
                        <p className="clinic-notice" role="status">
                            {notice}
                        </p>
                    )}
                    <Form
                        id="sign-in-form"
                        action="/login"
                        method="post"
                        className="clinic-stack"
                        resetOnSuccess={['password']}
                        onError={() => focusFormError('sign-in-form')}
                    >
                        {({ errors, processing }) => (
                            <>
                                <div className="clinic-field">
                                    <label htmlFor="staff-email">Email address</label>
                                    <input
                                        id="staff-email"
                                        name="email"
                                        type="email"
                                        autoComplete="username"
                                        autoCapitalize="none"
                                        spellCheck={false}
                                        required
                                        maxLength={254}
                                        aria-invalid={Boolean(errors.email)}
                                        aria-describedby={errors.email ? 'staff-email-error' : undefined}
                                    />
                                    {errors.email && (
                                        <p className="clinic-error" id="staff-email-error">
                                            {errors.email}
                                        </p>
                                    )}
                                </div>
                                <div className="clinic-field">
                                    <div className="clinic-login-field-heading">
                                        <label htmlFor="staff-password">Password</label>
                                        <button
                                            className="clinic-login-password-toggle"
                                            type="button"
                                            aria-pressed={showPassword}
                                            aria-controls="staff-password"
                                            onClick={() => setShowPassword(!showPassword)}
                                        >
                                            Show password
                                        </button>
                                    </div>
                                    <input
                                        id="staff-password"
                                        name="password"
                                        type={showPassword ? 'text' : 'password'}
                                        autoComplete="current-password"
                                        required
                                        aria-invalid={Boolean(errors.password)}
                                        aria-describedby={errors.password ? 'staff-password-error' : undefined}
                                    />
                                    {errors.password && (
                                        <p className="clinic-error" id="staff-password-error">
                                            {errors.password}
                                        </p>
                                    )}
                                </div>
                                <button className="clinic-button" type="submit" disabled={processing}>
                                    {processing ? 'Signing in…' : 'Sign in'}
                                </button>
                            </>
                        )}
                    </Form>
                    <p className="clinic-muted">Need access or a password reset? Contact your clinic administrator.</p>
                </section>
            </div>
        </main>
    );
}
