import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { bundleCaddy } from './caddy.mjs';
import { artifacts, buildClinicPayload, repository } from './clinic-payload.mjs';

const target = process.argv.slice(2);
const run = (command, args, options = {}) => execFileSync(command, args, { stdio: 'inherit', ...options });
const host = execFileSync('go', ['env', 'GOHOSTOS', 'GOHOSTARCH'], { encoding: 'utf8' }).trim().split(/\s+/);
const [platform, architecture] = target.length === 0 ? host : target;
if (
    (target.length !== 0 && target.length !== 2) ||
    !['darwin', 'linux', 'windows'].includes(platform) ||
    !['amd64', 'arm64'].includes(architecture) ||
    (platform === 'windows' && architecture !== 'amd64')
) {
    throw new Error('Usage: npm run package:installer -- [darwin|linux] [amd64|arm64], or -- windows amd64');
}

// A JSON array naming an Authenticode signing command, for example signtool or
// jsign with the provider's arguments. The packager appends the files to sign.
const signCommand = process.env.EASY_HMS_MUSHA_WINDOWS_SIGN_COMMAND;
if (signCommand && platform !== 'windows') throw new Error('EASY_HMS_MUSHA_WINDOWS_SIGN_COMMAND only applies to Windows packages');
const signer = signCommand ? JSON.parse(signCommand) : undefined;
if (signer && (!Array.isArray(signer) || signer.length === 0 || !signer.every((part) => typeof part === 'string'))) {
    throw new Error('EASY_HMS_MUSHA_WINDOWS_SIGN_COMMAND must be a JSON array of strings');
}

const name = `easy-hms-musha-${platform}-${architecture}`;
const windows = platform === 'windows';
mkdirSync(artifacts, { recursive: true });
const staging = mkdtempSync(join(artifacts, 'easy-hms-musha-package-'));
const bundle = join(staging, name);
try {
    buildClinicPayload(bundle, { platform, architecture });
    await bundleCaddy(bundle, { platform, architecture });
    for (const script of windows ? ['install.ps1', 'start.ps1'] : ['install.sh', 'start.sh']) {
        const destination = join(bundle, script);
        cpSync(join(import.meta.dirname, script), destination);
        if (!windows) chmodSync(destination, 0o755);
    }
    if (signer) {
        const [command, ...args] = signer;
        run(command, [...args, ...['clinic.exe', join('caddy', 'caddy.exe'), 'install.ps1', 'start.ps1'].map((file) => join(bundle, file))]);
    }
    cpSync(join(repository, 'docs', 'hosting', 'lan-deployment.md'), join(bundle, 'LAN-DEPLOYMENT.md'));
    const archive = join(artifacts, `${name}.${windows ? 'zip' : 'tar.gz'}`);
    if (!windows) {
        run('tar', ['-czf', archive, '-C', staging, name]);
    } else if (process.platform === 'win32') {
        run(join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-a', '-cf', archive, '-C', staging, name]);
    } else {
        const stagedArchive = join(staging, `${name}.zip`);
        run('zip', ['-qr', stagedArchive, name], { cwd: staging });
        copyFileSync(stagedArchive, archive);
    }
    console.log(`Installer: ${archive}`);
} finally {
    rmSync(staging, { recursive: true, force: true });
}
