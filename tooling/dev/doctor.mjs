import { spawnSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { developmentPorts } from './ports.mjs';

const web = new URL('../../apps/web/', import.meta.url);
const requiredGo = readFileSync(new URL('go.mod', web), 'utf8').match(/^go (\d+)\.(\d+)/m);
let failures = 0;

function check(ok, name, detail) {
    console.log(`${ok ? 'OK' : 'FAIL'} ${name}: ${detail}`);
    if (!ok) failures++;
}

function probe(command, args) {
    const result = spawnSync(command, args, { encoding: 'utf8', timeout: 3500 });
    return result.status === 0 ? (result.stdout ?? '').trim() : null;
}

function portStatus(port) {
    return new Promise((resolveStatus) => {
        const socket = createServer();
        socket.once('error', (error) => resolveStatus(error.code));
        socket.listen(port, '127.0.0.1', () => socket.close(() => resolveStatus('free')));
    });
}

check(Number(process.versions.node.split('.')[0]) === 24, 'Node', `${process.version} (use Node 24)`);
const installedGo = (probe('go', ['version']) ?? '').match(/^go version go(\d+)\.(\d+)(?:\.(\d+))?/);
const goMajor = Number(installedGo?.[1]);
const minimumMajor = Number(requiredGo?.[1]);
const goSupported = goMajor > minimumMajor || (goMajor === minimumMajor && Number(installedGo?.[2]) >= Number(requiredGo?.[2]));
check(goSupported, 'Go', installedGo?.[0] ?? `Put Go ${requiredGo?.[1]}.${requiredGo?.[2]} or newer on PATH`);
const caddy = probe('caddy', ['version']);
check(caddy !== null, 'Caddy', caddy?.match(/\bv\d+\.\d+\.\d+/)?.[0] ?? (caddy === null ? 'Install Caddy for npm run dev' : 'Installed (version unavailable)'));
check(existsSync(new URL('../../node_modules/vite-plus/package.json', import.meta.url)), 'npm packages', 'Run npm ci from the root if missing');
console.log(probe('cargo', ['--version']) ? 'OK Cargo: launcher toolchain available' : 'INFO Cargo is only required for the desktop launcher');
console.log(existsSync(new URL('.env', web)) ? 'OK Clinic .env exists' : 'WARN Clinic .env is missing; follow docs/contributing/development.md');

try {
    const ports = developmentPorts();
    const states = await Promise.all(Object.entries(ports).map(async ([name, port]) => [name, port, await portStatus(port)]));
    for (const [name, port, state] of states) {
        const detail = state === 'EADDRINUSE' ? 'occupied (possibly by an already running dev server)' : state === 'free' ? 'free' : 'could not check';
        console.log(`${state === 'free' ? 'OK' : 'WARN'} ${name}: loopback ${port} is ${detail}`);
    }
    const storage = resolve(import.meta.dirname, '../../apps/web', process.env.EASY_HMS_MUSHA_DEV_CADDY_STORAGE || 'storage/framework/caddy');
    const cert = resolve(storage, 'pki/authorities/local/root.crt');
    if (!existsSync(cert)) {
        console.log('INFO Dev HTTPS CA not created yet. Start npm run dev and follow the trust steps in docs/contributing/development.md.');
    } else {
        try {
            const root = new X509Certificate(readFileSync(cert));
            const now = Date.now();
            if (now < Date.parse(root.validFrom) || now > Date.parse(root.validTo)) throw new Error('expired');
            console.log('OK Dev HTTPS CA exists and is within its validity period');
        } catch {
            console.log('WARN Dev HTTPS CA is invalid or expired; see docs/contributing/development.md');
        }
    }
    if (states.some(([name, , state]) => name === 'https' && state === 'EADDRINUSE')) {
        const origin = `https://localhost:${ports.https}/up`;
        const args = ['--noproxy', '*', '--silent', '--fail', '--max-time', '3', origin];
        if (probe('curl', args) !== null) {
            console.log('OK Dev HTTPS health endpoint responds with curl’s normal certificate trust');
        } else if (existsSync(cert) && probe('curl', ['--cacert', cert, ...args]) !== null) {
            console.log('WARN Dev HTTPS works with the local CA, but curl does not trust it by default. See docs/contributing/development.md.');
        } else {
            console.log('WARN Could not verify the dev HTTPS health endpoint. Check the listener and Caddy configuration.');
        }
    }
} catch (error) {
    check(false, 'Dev ports', error.message);
}

if (failures) process.exitCode = 1;
