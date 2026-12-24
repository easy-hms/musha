import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

export const overdueBookingDay = '2001-01-08';
export type ClinicClock = { instant: string; timezone: string };
export const defaultClinicClock: ClinicClock = { instant: '2030-04-15T12:00:00Z', timezone: 'UTC' };

export function clinicEnvironment(cwd: string, password: string, clock = defaultClinicClock) {
    return {
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
        TEMP: process.env.TEMP,
        TMP: process.env.TMP,
        TZ: clock.timezone,
        APP_ENV: 'testing',
        APP_NAME: 'Synthetic Clinic',
        APP_DEBUG: 'true',
        APP_KEY: `base64:${randomBytes(32).toString('base64')}`,
        DATABASE_URL: `sqlite:${join(cwd, 'clinic.sqlite')}`,
        SESSION_DRIVER: 'database',
        CACHE_STORE: 'memory',
        QUEUE_CONNECTION: 'sync',
        BCRYPT_ROUNDS: '4',
        OTEL_SDK_DISABLED: 'true',
        E2E_PASSWORD: password,
        E2E_OVERDUE_BOOKING_DAY: overdueBookingDay,
        E2E_CLINIC_TIME: clock.instant,
    };
}

export type Clinic = { password: string; origin: string; clock: ClinicClock; setupToken?: string };
type ClinicHost = { root: string; binary: string; password: string };

export async function withClinic(
    clock: ClinicClock,
    freshClinic: boolean,
    use: (clinic: Clinic) => Promise<void>,
    failureLog: (log: string) => Promise<void>,
) {
    const root = process.env.PLAYWRIGHT_CLINIC_ROOT;
    const binary = process.env.PLAYWRIGHT_CLINIC_BINARY;
    const password = process.env.PLAYWRIGHT_CLINIC_PASSWORD;
    if (!root || !binary || !password) throw new Error('Run this suite with its Playwright config and global setup.');
    await runClinic({ root, binary, password }, clock, freshClinic, use, failureLog);
}

export async function runClinic(
    { root, binary, password }: ClinicHost,
    clock: ClinicClock,
    freshClinic: boolean,
    use: (clinic: Clinic) => Promise<void>,
    failureLog: (log: string) => Promise<void>,
) {
    const cwd = mkdtempSync(join(root, 'case-'));
    let log = '';
    try {
        copyFileSync(
            join(root, 'case-template', freshClinic ? 'fresh.sqlite' : 'clinic.sqlite'),
            join(cwd, 'clinic.sqlite'),
        );
        symlinkSync(join(root, 'public'), join(cwd, 'public'), 'junction');
        const setupToken = freshClinic ? randomBytes(32).toString('hex') : undefined;
        if (!freshClinic) {
            execFileSync(binary, ['clinic:timezone', clock.timezone], {
                cwd,
                env: clinicEnvironment(cwd, password, clock),
                stdio: 'pipe',
            });
        }
        const server = spawn(binary, ['serve', '--host=127.0.0.1', '--port=0'], {
            cwd,
            env: { ...clinicEnvironment(cwd, password, clock), EASY_HMS_MUSHA_SETUP_TOKEN: setupToken },
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        const stopped = new Promise<void>((resolve) => server.once('close', () => resolve()));
        let startupTimer: ReturnType<typeof setTimeout> | undefined;
        try {
            const origin = await new Promise<string>((resolve, reject) => {
                const onOutput = (chunk: Buffer) => {
                    log += chunk.toString();
                    const match = log.match(/Server running at `(?<origin>http:\/\/127\.0\.0\.1:\d+)`/);
                    if (match?.groups) resolve(match.groups.origin);
                };
                server.stdout.on('data', onOutput);
                server.stderr.on('data', onOutput);
                server.once('error', reject);
                server.once('close', () => reject(new Error(`Clinic exited before startup:\n${log}`)));
                startupTimer = setTimeout(() => reject(new Error(`Clinic did not start:\n${log}`)), 10_000);
            });
            clearTimeout(startupTimer);
            await Promise.race([
                use({ origin, password, clock, setupToken }),
                stopped.then(() => {
                    throw new Error('The synthetic clinic exited unexpectedly.');
                }),
            ]);
        } finally {
            clearTimeout(startupTimer);
            server.kill('SIGTERM');
            const force = setTimeout(() => server.kill('SIGKILL'), 3000);
            await stopped;
            clearTimeout(force);
        }
    } finally {
        try {
            await failureLog(log);
        } finally {
            rmSync(cwd, { recursive: true, force: true });
        }
    }
}
