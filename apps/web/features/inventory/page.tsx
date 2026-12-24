import { Form, Head, Link } from '@inertiajs/react';
import { useState } from 'react';
import { ClinicShell } from '../../ui/clinic-shell';
import { Empty } from '../../ui/empty';
import { useClinicTime } from '../../ui/clinic-time';

interface Frame {
    id: string;
    name: string;
    code: string;
    onHand: number;
    reserved: number;
    version: number;
    threshold: number;
}

interface Movement {
    id: string;
    kind: keyof typeof movements;
    reason: string;
    actor: string | null;
    orderId: string | null;
    orderNumber: number | null;
    onHandDelta: number;
    reservedDelta: number;
    onHandAfter: number;
    reservedAfter: number;
    recordedAt: string;
}

const movements = {
    opening: 'Opening balance',
    count: 'Physical count',
    adjustment: 'Adjustment',
    reserve: 'Reserved',
    release: 'Released',
    handover: 'Handed over',
};
const signed = (units: number) => (units > 0 ? `+${units}` : String(units));

export default function Inventory({
    frame,
    rows,
    page,
    pages,
}: {
    frame: Frame;
    rows: Movement[];
    page: number;
    pages: number;
}) {
    const clinicTime = useClinicTime();
    const [kind, setKind] = useState('count');
    const base = `/administration/catalog/frames/${frame.id}`;
    const available = frame.onHand - frame.reserved;
    return (
        <ClinicShell active="catalog">
            <Head title={`${frame.name} stock`} />
            <header className="clinic-heading">
                <Link href="/administration/catalog" className="clinic-link">
                    Dispensing catalog
                </Link>
                <h1>{frame.name} stock</h1>
                <p>
                    {frame.code} · {available <= frame.threshold ? 'Low stock' : 'In stock'}
                </p>
            </header>
            <dl className="mb-6 grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-3">
                {[
                    ['On hand', frame.onHand],
                    ['Reserved', frame.reserved],
                    ['Available', available],
                ].map(([label, value]) => (
                    <div className="rounded-xl border border-clinic-line bg-clinic-surface p-4" key={label}>
                        <dt className="text-sm text-clinic-muted">{label}</dt>
                        <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
                    </div>
                ))}
            </dl>
            <div className="mb-6 grid items-start gap-4 lg:grid-cols-2">
                <section className="clinic-card clinic-stack">
                    <h2 id="stock-movement">Record stock</h2>
                    <Form
                        method="post"
                        action={`${base}/stock`}
                        aria-labelledby="stock-movement"
                        className="clinic-stack"
                        resetOnSuccess
                    >
                        {({ errors, processing }) => (
                            <>
                                <input type="hidden" name="version" value={frame.version} />
                                <label className="clinic-field">
                                    Movement type
                                    <select name="kind" value={kind} onChange={(event) => setKind(event.target.value)}>
                                        <option value="count">Physical count</option>
                                        <option value="adjustment">Adjust stock</option>
                                    </select>
                                </label>
                                <label className="clinic-field">
                                    {kind === 'count'
                                        ? 'Counted units (including reserved frames)'
                                        : 'Units to add or remove'}
                                    <input
                                        key={kind}
                                        name="units"
                                        type="number"
                                        min={kind === 'count' ? 0 : -1000000}
                                        max={1000000}
                                        required
                                        aria-invalid={Boolean(errors.units)}
                                        aria-describedby={errors.units ? 'stock-error' : undefined}
                                    />
                                </label>
                                <label className="clinic-field">
                                    Reason
                                    <textarea
                                        name="reason"
                                        maxLength={500}
                                        required
                                        aria-invalid={Boolean(errors.reason)}
                                        aria-describedby={errors.reason ? 'stock-error' : undefined}
                                    />
                                </label>
                                {Object.keys(errors).length > 0 && (
                                    <p className="clinic-error" role="alert" id="stock-error">
                                        {Object.values(errors)[0]}
                                    </p>
                                )}
                                <div>
                                    <button className="clinic-button" type="submit" disabled={processing}>
                                        Record movement
                                    </button>
                                </div>
                            </>
                        )}
                    </Form>
                </section>
                <section className="clinic-card clinic-stack">
                    <h2 id="stock-threshold">Low-stock alert</h2>
                    <p className="text-sm text-clinic-muted">
                        Flag this frame when its available units reach or fall below the threshold.
                    </p>
                    <Form
                        method="post"
                        action={`${base}/threshold`}
                        aria-labelledby="stock-threshold"
                        className="clinic-stack"
                    >
                        {({ errors, processing }) => (
                            <>
                                <label className="clinic-field">
                                    Available units threshold
                                    <input
                                        name="threshold"
                                        type="number"
                                        defaultValue={frame.threshold}
                                        min={0}
                                        max={1000000}
                                        required
                                        aria-invalid={Boolean(errors.threshold)}
                                        aria-describedby={errors.threshold ? 'threshold-error' : undefined}
                                    />
                                </label>
                                {errors.threshold && (
                                    <p id="threshold-error" className="clinic-error" role="alert">
                                        {errors.threshold}
                                    </p>
                                )}
                                <div>
                                    <button className="clinic-button" type="submit" disabled={processing}>
                                        Save threshold
                                    </button>
                                </div>
                            </>
                        )}
                    </Form>
                </section>
            </div>
            <section className="clinic-card clinic-stack" aria-labelledby="movement-history">
                <h2 id="movement-history">Movement history</h2>
                {rows.length === 0 ? (
                    <Empty
                        title="No stock movements"
                        description="Record a count or adjustment to start the history."
                    />
                ) : (
                    <ol className="divide-y divide-clinic-line">
                        {rows.map((row) => (
                            <li key={row.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                                <div className="min-w-0 wrap-break-word">
                                    <p className="font-medium">
                                        {movements[row.kind]}
                                        {row.orderNumber ? ` · Order #${row.orderNumber}` : ''}
                                    </p>
                                    <p>{row.reason}</p>
                                    <p className="text-clinic-muted">
                                        {row.actor ?? 'System'} ·{' '}
                                        <time dateTime={row.recordedAt}>{clinicTime.dateTime(row.recordedAt)}</time>
                                    </p>
                                </div>
                                <p className="text-clinic-muted tabular-nums">
                                    {row.onHandAfter} on hand ({signed(row.onHandDelta)}) · {row.reservedAfter} reserved
                                    ({signed(row.reservedDelta)})
                                </p>
                            </li>
                        ))}
                    </ol>
                )}
                {pages > 1 && (
                    <nav className="flex flex-wrap gap-4 text-sm" aria-label="Stock history pages">
                        {page > 1 && (
                            <Link className="clinic-link" href={`${base}/stock?page=${page - 1}`}>
                                Previous page
                            </Link>
                        )}
                        <span>
                            Page {page} of {pages}
                        </span>
                        {page < pages && (
                            <Link className="clinic-link" href={`${base}/stock?page=${page + 1}`}>
                                Next page
                            </Link>
                        )}
                    </nav>
                )}
            </section>
        </ClinicShell>
    );
}
