import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('..', import.meta.url));
const root = fileURLToPath(new URL('../../..', import.meta.url));
const target = process.argv.slice(2);
const run = (command, args, options = {}) => execFileSync(command, args, { stdio: 'inherit', ...options });
const host = execFileSync('go', ['env', 'GOHOSTOS', 'GOHOSTARCH'], { encoding: 'utf8' }).trim().split(/\s+/);
const [platform, architecture] = target.length === 0 ? host : target;
if (
    (target.length !== 0 && target.length !== 2) ||
    !['darwin', 'linux'].includes(platform) ||
    !['amd64', 'arm64'].includes(architecture)
) {
    throw new Error('Usage: npm run package:installer -- [darwin|linux] [amd64|arm64]');
}

const name = `lara-lan-${platform}-${architecture}`;
const output = join(root, '.agents', 'artifacts');
mkdirSync(output, { recursive: true });
const staging = mkdtempSync(join(tmpdir(), 'lara-lan-package-'));
const bundle = join(staging, name);
try {
    run('npm', ['run', 'build'], { cwd: root });
    mkdirSync(join(bundle, 'public'), { recursive: true });
    run('go', ['build', '-trimpath', '-o', join(bundle, 'clinic'), '.'], {
        cwd: app,
        env: { ...process.env, GOOS: platform, GOARCH: architecture, CGO_ENABLED: '0' },
    });
    for (const asset of ['build', 'clinic-sign-in.svg', 'favicon.ico']) {
        cpSync(join(app, 'public', asset), join(bundle, 'public', asset), { recursive: true });
    }
    for (const script of ['install.sh', 'start.sh']) {
        const destination = join(bundle, script);
        cpSync(join(app, 'release', script), destination);
        chmodSync(destination, 0o755);
    }
    cpSync(join(app, 'release', 'install.env'), join(bundle, 'install.env'));
    cpSync(join(root, 'docs', 'lan-deployment.md'), join(bundle, 'LAN-DEPLOYMENT.md'));
    const archive = join(output, `${name}.tar.gz`);
    run('tar', ['-czf', archive, '-C', staging, name]);
    console.log(`Installer: ${archive}`);
} finally {
    rmSync(staging, { recursive: true, force: true });
}
