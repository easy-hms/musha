import { once } from 'node:events';
import { prepareClinicHost } from './build-host.ts';
import { defaultClinicClock, runClinic } from './clinic-host.ts';

if (process.argv.length > 2) throw new Error('The demo does not accept database, port, or installation options.');

const stop = new AbortController();
const requestStop = () => stop.abort();
process.on('SIGINT', requestStop);
process.on('SIGTERM', requestStop);

try {
    const host = prepareClinicHost(true);
    try {
        await runClinic(
            host,
            defaultClinicClock,
            false,
            async ({ origin, password, clock }) => {
                if (stop.signal.aborted) return;
                console.log(`\nSynthetic clinic: ${origin}/login`);
                console.log(`Clinic date: ${clock.instant.slice(0, 10)} (${clock.timezone})`);
                console.log(
                    'Accounts: admin@clinic.example.test, clinician@clinic.example.test, staff@clinic.example.test',
                );
                console.log(`Synthetic password: ${password}`);
                console.log('Press Ctrl+C to stop and discard this demo.\n');
                await once(stop.signal, 'abort');
            },
            async (log) => {
                if (!stop.signal.aborted) console.error(log);
            },
        );
    } finally {
        host.clean();
    }
} catch (error) {
    if (!stop.signal.aborted) throw error;
} finally {
    process.off('SIGINT', requestStop);
    process.off('SIGTERM', requestStop);
}
