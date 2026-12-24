import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clinicEnvironment } from './clinic-host.ts';

export function prepareClinicHost(demo = false) {
    const artifacts = fileURLToPath(new URL('../../../../.agents/artifacts/', import.meta.url));
    mkdirSync(artifacts, { recursive: true });
    const root = mkdtempSync(join(realpathSync(artifacts), 'easy-hms-local-e2e-'));
    const binary = join(root, process.platform === 'win32' ? 'clinic.exe' : 'clinic');
    const password = randomBytes(24).toString('hex');
    const clean = () => rmSync(root, { recursive: true, force: true });
    try {
        execFileSync('go', ['build', '-o', binary, './tests/e2e/host'], {
            cwd: fileURLToPath(new URL('../..', import.meta.url)),
            stdio: 'inherit',
        });
        const source = fileURLToPath(new URL('../../public', import.meta.url));
        const assets = join(root, 'public');
        mkdirSync(assets);
        for (const entry of ['build', 'clinic-sign-in.svg', 'favicon.ico']) {
            cpSync(join(source, entry), join(assets, entry), { recursive: true });
        }
        const template = join(root, 'case-template');
        mkdirSync(template);
        const run = (args: string[]) => {
            execFileSync(binary, args, { cwd: template, env: clinicEnvironment(template, password), stdio: 'pipe' });
            const wal = join(template, 'clinic.sqlite-wal');
            if (existsSync(wal) && statSync(wal).size > 0)
                throw new Error('The SQLite template has uncheckpointed writes.');
        };
        run(['migrate']);
        copyFileSync(join(template, 'clinic.sqlite'), join(template, 'fresh.sqlite'));
        run(['db:seed', 'playwright']);
        if (demo) run(['db:seed', 'demo']);
    } catch (error) {
        clean();
        throw error;
    }
    return { root, binary, password, clean };
}

export default function buildHost() {
    const host = prepareClinicHost();
    process.env.PLAYWRIGHT_CLINIC_ROOT = host.root;
    process.env.PLAYWRIGHT_CLINIC_BINARY = host.binary;
    process.env.PLAYWRIGHT_CLINIC_PASSWORD = host.password;
    return host.clean;
}
