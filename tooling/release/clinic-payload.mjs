import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const repository = join(import.meta.dirname, '..', '..');
export const artifacts = join(repository, '.agents', 'artifacts');
const web = join(repository, 'apps', 'web');
export const { version: clinicVersion } = JSON.parse(readFileSync(join(web, 'package.json'), 'utf8'));

export function buildClinicPayload(directory, { platform, architecture }) {
    const npmCli = process.env.npm_execpath;
    if (!npmCli) throw new Error('Build the clinic payload through an npm release command.');

    const publicDirectory = join(directory, 'public');
    mkdirSync(publicDirectory, { recursive: true });
    const buildDirectory = join(publicDirectory, 'build');
    execFileSync(
        process.execPath,
        [npmCli, 'run', 'build', '--workspace', '@easy-hms-local/web', '--', '--outDir', buildDirectory, '--emptyOutDir'],
        { cwd: repository, stdio: 'inherit' },
    );
    const executable = join(directory, platform === 'windows' ? 'clinic.exe' : 'clinic');
    execFileSync('go', ['build', '-trimpath', '-o', executable, '.'], {
        cwd: web,
        env: { ...process.env, GOOS: platform, GOARCH: architecture, CGO_ENABLED: '0' },
        stdio: 'inherit',
    });
    for (const asset of ['clinic-sign-in.svg', 'favicon.ico']) {
        copyFileSync(join(web, 'public', asset), join(publicDirectory, asset));
    }
    copyFileSync(join(import.meta.dirname, 'install.env'), join(directory, 'install.env'));
    const metadata = { version: clinicVersion, platform, architecture };
    writeFileSync(join(directory, 'payload.json'), JSON.stringify(metadata) + '\n');
    return executable;
}
