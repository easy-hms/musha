import { Form, Head, Link } from '@inertiajs/react';
import { Empty } from '../../../platform/ui/empty';
import { ClinicShell } from '../../../platform/clinic-shell';

interface Lens {
    id: number;
    code: string;
    name: string;
    currency: string;
    priceMinor: number;
    tintMinor: number;
}
interface Band {
    id: number;
    maxSphere: number;
    maxCylinder: number;
    priceMinor: number;
}

const decimal = (hundredths: number) => (hundredths / 100).toFixed(2);
const dioptrePattern = '[0-9]{1,2}(\\.[0-9]{1,2})?';
const pricePattern = '[0-9]{1,7}(\\.[0-9]{1,2})?';

export default function LensPricing({ lens, bands }: { lens: Lens; bands: Band[] }) {
    const base = `/administration/catalog/lenses/${lens.id}/pricing`;
    const format = new Intl.NumberFormat(undefined, { style: 'currency', currency: lens.currency });
    const money = (minor: number) => format.format(minor / 100);
    return (
        <ClinicShell active="catalog">
            <Head title={`${lens.name} pricing`} />
            <header className="clinic-heading">
                <Link href="/administration/catalog" className="clinic-link">
                    Dispensing catalog
                </Link>
                <h1>{lens.name} pricing</h1>
                <p>
                    {lens.code} · {lens.currency} ·{' '}
                    {bands.length ? 'Optical bands' : `Fixed price ${money(lens.priceMinor)}`}
                </p>
            </header>
            <div className="mb-6 grid items-start gap-4 lg:grid-cols-2">
                <section className="clinic-card clinic-stack">
                    <h2 id="lens-band">Set a price band</h2>
                    <p className="text-sm text-clinic-muted">
                        Enter inclusive absolute limits in dioptres. Saving the same limits replaces their price for
                        future quotes.
                    </p>
                    <Form
                        action={`${base}/bands`}
                        method="post"
                        aria-labelledby="lens-band"
                        className="clinic-stack"
                        resetOnSuccess
                    >
                        {({ errors, processing }) => (
                            <>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <label className="clinic-field">
                                        Maximum sphere
                                        <input
                                            name="sphere"
                                            inputMode="decimal"
                                            pattern={dioptrePattern}
                                            required
                                            aria-invalid={Boolean(errors.sphere)}
                                            aria-describedby={errors.sphere ? 'band-error' : undefined}
                                        />
                                    </label>
                                    <label className="clinic-field">
                                        Maximum cylinder
                                        <input
                                            name="cylinder"
                                            inputMode="decimal"
                                            pattern={dioptrePattern}
                                            required
                                            aria-invalid={Boolean(errors.cylinder)}
                                            aria-describedby={errors.cylinder ? 'band-error' : undefined}
                                        />
                                    </label>
                                </div>
                                <label className="clinic-field">
                                    Band price ({lens.currency})
                                    <input
                                        name="price"
                                        inputMode="decimal"
                                        pattern={pricePattern}
                                        required
                                        aria-invalid={Boolean(errors.price)}
                                        aria-describedby={errors.price ? 'band-error' : undefined}
                                    />
                                </label>
                                {Object.keys(errors).length > 0 && (
                                    <p id="band-error" className="clinic-error" role="alert">
                                        {Object.values(errors)[0]}
                                    </p>
                                )}
                                <div>
                                    <button className="clinic-button" type="submit" disabled={processing}>
                                        Save price band
                                    </button>
                                </div>
                            </>
                        )}
                    </Form>
                </section>
                <section className="clinic-card clinic-stack">
                    <h2 id="lens-tint">Tint surcharge</h2>
                    <p className="text-sm text-clinic-muted">
                        Adds one charge per lens package when a tint is specified. Use zero to include tint at no
                        additional cost.
                    </p>
                    <Form action={`${base}/tint`} method="post" aria-labelledby="lens-tint" className="clinic-stack">
                        {({ errors, processing }) => (
                            <>
                                <label className="clinic-field">
                                    Surcharge ({lens.currency})
                                    <input
                                        name="tintPrice"
                                        defaultValue={decimal(lens.tintMinor)}
                                        inputMode="decimal"
                                        pattern={pricePattern}
                                        required
                                        aria-invalid={Boolean(errors.tintPrice)}
                                        aria-describedby={errors.tintPrice ? 'tint-error' : undefined}
                                    />
                                </label>
                                {errors.tintPrice && (
                                    <p id="tint-error" className="clinic-error" role="alert">
                                        {errors.tintPrice}
                                    </p>
                                )}
                                <div>
                                    <button className="clinic-button" type="submit" disabled={processing}>
                                        Save surcharge
                                    </button>
                                </div>
                            </>
                        )}
                    </Form>
                </section>
            </div>
            <section className="clinic-card clinic-stack" aria-labelledby="active-bands">
                <h2 id="active-bands">Active bands</h2>
                <p className="text-sm text-clinic-muted">
                    The first band covering both eyes applies, ordered by sphere limit then cylinder limit. Once a band
                    exists, prescriptions outside all bands cannot use this package.
                </p>
                {bands.length === 0 ? (
                    <Empty
                        title="No optical price bands"
                        description={`Quotes use the fixed price of ${money(lens.priceMinor)} before any tint surcharge.`}
                    />
                ) : (
                    <ul className="divide-y divide-clinic-line">
                        {bands.map((band) => (
                            <li
                                key={band.id}
                                className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                            >
                                <p>
                                    <strong>{money(band.priceMinor)}</strong> · up to {decimal(band.maxSphere)} sphere /{' '}
                                    {decimal(band.maxCylinder)} cylinder
                                </p>
                                <Form action={`${base}/bands/${band.id}`} method="delete">
                                    {({ processing }) => (
                                        <button
                                            type="submit"
                                            disabled={processing}
                                            className="clinic-button clinic-secondary"
                                            aria-label={`Remove band ${decimal(band.maxSphere)} sphere / ${decimal(band.maxCylinder)} cylinder`}
                                        >
                                            Remove band
                                        </button>
                                    )}
                                </Form>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </ClinicShell>
    );
}
