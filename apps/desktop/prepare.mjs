import { mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { bundleCaddy } from '../../tooling/release/caddy.mjs';
import { artifacts, buildClinicPayload } from '../../tooling/release/clinic-payload.mjs';

const platform = { darwin: 'darwin', linux: 'linux', win32: 'windows' }[process.platform];
const architecture = { arm64: 'arm64', x64: 'amd64' }[process.arch];
if (!platform || !architecture) throw new Error('Build the launcher natively on an ARM64 or x64 desktop host.');

const generated = join(import.meta.dirname, 'src-tauri', 'generated');
const destination = join(generated, 'payload');
mkdirSync(artifacts, { recursive: true });
const staging = mkdtempSync(join(artifacts, 'easy-hms-musha-desktop-'));
try {
    const payload = join(staging, 'payload');
    buildClinicPayload(payload, { platform, architecture });
    await bundleCaddy(payload, { platform, architecture });
    mkdirSync(generated, { recursive: true });
    rmSync(destination, { recursive: true, force: true });
    renameSync(payload, destination);
} finally {
    rmSync(staging, { recursive: true, force: true });
}
