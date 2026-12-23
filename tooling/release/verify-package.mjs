import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:https';
import { createServer } from 'node:net';
import { basename, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { artifacts, clinicVersion } from './clinic-payload.mjs';

const archive = resolve(process.argv[2]);
mkdirSync(artifacts, { recursive: true });
const root = mkdtempSync(join(artifacts, 'lara-lan-package-smoke-'));
const platform = process.platform === 'win32' ? 'windows' : process.platform;
const architecture = process.arch === 'x64' ? 'amd64' : process.arch;
const bundle = `lara-lan-${platform}-${architecture}`;
const directory = join(root, bundle);
const executable = join(directory, platform === 'windows' ? 'clinic.exe' : 'clinic');
const children = [];

async function freePort() {
    const listener = createServer().listen(0, '127.0.0.1');
    await once(listener, 'listening');
    const { port } = listener.address();
    listener.close();
    await once(listener, 'close');
    return port;
}

function start(command, args, env) {
    const child = spawn(command, args, { cwd: directory, env, stdio: 'inherit' });
    children.push({ child, closed: once(child, 'close') });
    return child;
}

async function stop(child) {
    const { closed } = children.find((entry) => entry.child === child);
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await closed;
}

async function waitFor(child, check, message) {
    const deadline = Date.now() + 12_000;
    while (Date.now() < deadline && child.exitCode === null) {
        if (await check().catch(() => false)) return;
        await delay(150);
    }
    assert.fail(message);
}

async function startClinic(env, port) {
    const server = start(executable, ['serve'], { ...env, SERVER_PORT: String(port) });
    await waitFor(
        server,
        () => fetch(`http://127.0.0.1:${port}/up`, { signal: AbortSignal.timeout(500) }).then((response) => response.ok),
        'Packaged clinic did not start',
    );
    return server;
}

// Connects to loopback while presenting the LAN name, so no hosts-file change is needed.
function httpsGet(address, port, path, ca) {
    return new Promise((resolve, reject) => {
        const outgoing = request(
            { host: '127.0.0.1', port, path, servername: address, headers: { host: `${address}:${port}` }, ca, timeout: 2_000 },
            (response) => {
                response.resume();
                response.on('end', () => resolve(response));
            },
        );
        outgoing.on('timeout', () => outgoing.destroy(new Error('HTTPS request timed out')));
        outgoing.on('error', reject);
        outgoing.end();
    });
}

try {
    assert.equal(basename(archive), `${bundle}.${platform === 'windows' ? 'zip' : 'tar.gz'}`);
    const tar = platform === 'windows' ? join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar';
    execFileSync(tar, ['-xf', archive, '-C', root], { stdio: 'inherit' });
    assert.deepEqual(JSON.parse(readFileSync(join(directory, 'payload.json'), 'utf8')), {
        version: clinicVersion,
        platform,
        architecture,
    });
    if (platform === 'windows') {
        const overwrite = spawnSync(
            'pwsh',
            ['-NoProfile', '-NonInteractive', '-File', join(directory, 'install.ps1'), '-Destination', directory],
            { encoding: 'utf8' },
        );
        if (overwrite.error) throw overwrite.error;
        assert.equal(overwrite.status, 1);
        assert.match(overwrite.stderr, /Existing installations are never overwritten/);
    }
    copyFileSync(join(directory, 'install.env'), join(directory, '.env'));
    mkdirSync(join(directory, 'storage'));
    const env = {
        ...process.env,
        APP_KEY: undefined,
        DATABASE_URL: 'sqlite:storage/database.sqlite',
        SERVER_HOST: '127.0.0.1',
        OTEL_SDK_DISABLED: 'true',
    };
    for (const args of [['key:generate'], ['migrate', '--force']]) {
        execFileSync(executable, args, { cwd: directory, env, stdio: 'inherit' });
    }
    assert.match(readFileSync(join(directory, '.env'), 'utf8'), /^APP_KEY=base64:.+$/m);

    const port = await freePort();
    let server = await startClinic(env, port);
    const origin = `http://127.0.0.1:${port}`;
    const response = await fetch(`${origin}/login`);
    assert.equal(response.status, 200);
    const login = await response.text();
    assert.match(login, /features\/users\/page/);
    const manifest = JSON.parse(readFileSync(join(directory, 'public', 'build', 'manifest.json'), 'utf8'));
    const entry = `/build/${manifest['app.tsx'].file}`;
    assert.ok(login.includes(entry), 'The app uses the packaged frontend entry');
    assert.equal((await fetch(`${origin}${entry}`)).status, 200);
    assert.equal((await fetch(`${origin}/clinic-sign-in.svg`)).status, 200);

    const caddy = join(directory, 'caddy', platform === 'windows' ? 'caddy.exe' : 'caddy');
    if (platform !== 'darwin') assert.ok(existsSync(caddy), 'The package bundles Caddy');
    if (existsSync(caddy)) {
        const address = 'clinic-smoke.home.arpa';
        const httpsPort = await freePort();
        execFileSync(executable, ['lan:configure', `--address=${address}`, `--port=${httpsPort}`], {
            cwd: directory,
            env: { ...env, SERVER_PORT: String(port) },
            stdio: 'inherit',
        });
        const configured = readFileSync(join(directory, '.env'), 'utf8');
        assert.match(configured, new RegExp(`^APP_URL=https://${address.replaceAll('.', '\\.')}:${httpsPort}$`, 'm'));
        assert.match(configured, /^SESSION_SECURE_COOKIE=true$/m);
        assert.match(configured, /^LARA_LAN_TRUST_LOOPBACK_PROXY=true$/m);
        await stop(server);
        server = await startClinic(env, port);

        const storage = join(directory, 'storage');
        const proxy = start(caddy, ['run', '--config', 'Caddyfile', '--adapter', 'caddyfile'], {
            ...process.env,
            XDG_DATA_HOME: storage,
            XDG_CONFIG_HOME: storage,
        });
        const certificate = join(storage, 'caddy', 'pki', 'authorities', 'local', 'root.crt');
        await waitFor(
            proxy,
            async () => existsSync(certificate) && (await httpsGet(address, httpsPort, '/up', readFileSync(certificate))).statusCode === 200,
            'The bundled Caddy did not serve the clinic over HTTPS',
        );
        const ca = readFileSync(certificate);
        const secureLogin = await httpsGet(address, httpsPort, '/login', ca);
        assert.equal(secureLogin.statusCode, 200);
        const cookies = secureLogin.headers['set-cookie'] ?? [];
        assert.ok(cookies.length > 0 && cookies.every((cookie) => /;\s*secure/i.test(cookie)), 'Cookies are Secure over LAN HTTPS');
        await assert.rejects(httpsGet(address, httpsPort, '/up'), 'A client without the clinic root rejects the certificate');
    }
    console.log(`Verified ${basename(archive)}: fresh SQLite migration, login, static assets, and any bundled LAN HTTPS.`);
} finally {
    for (const { child } of [...children].reverse()) await stop(child);
    rmSync(root, { recursive: true, force: true });
}
