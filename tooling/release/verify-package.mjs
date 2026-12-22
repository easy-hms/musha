import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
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
let server;
let stopped;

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

    const listener = createServer().listen(0, '127.0.0.1');
    await once(listener, 'listening');
    const { port } = listener.address();
    listener.close();
    await once(listener, 'close');
    server = spawn(executable, ['serve'], {
        cwd: directory,
        env: { ...env, SERVER_PORT: String(port) },
        stdio: 'inherit',
    });
    stopped = once(server, 'close');
    const origin = `http://127.0.0.1:${port}`;
    const deadline = Date.now() + 12_000;
    let ready = false;
    while (!ready && Date.now() < deadline && server.exitCode === null) {
        ready = await fetch(`${origin}/up`, { signal: AbortSignal.timeout(500) })
            .then((response) => response.ok)
            .catch(() => false);
        if (!ready) await delay(150);
    }
    assert.ok(ready, 'Packaged clinic did not start');
    const response = await fetch(`${origin}/login`);
    assert.equal(response.status, 200);
    const login = await response.text();
    assert.match(login, /features\/users\/page/);
    const manifest = JSON.parse(readFileSync(join(directory, 'public', 'build', 'manifest.json'), 'utf8'));
    const entry = `/build/${manifest['app.tsx'].file}`;
    assert.ok(login.includes(entry), 'The app uses the packaged frontend entry');
    assert.equal((await fetch(`${origin}${entry}`)).status, 200);
    assert.equal((await fetch(`${origin}/clinic-sign-in.svg`)).status, 200);
    console.log(`Verified ${basename(archive)}: fresh SQLite migration, login, and static assets.`);
} finally {
    if (server) {
        server.kill();
        await stopped;
    }
    rmSync(root, { recursive: true, force: true });
}
