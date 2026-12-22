import { spawnSync } from 'node:child_process';
import concurrently from 'concurrently';

if (spawnSync('caddy', ['version'], { stdio: 'ignore' }).status !== 0) {
    console.error(
        'Caddy is required for local HTTPS. Install it from https://caddyserver.com/docs/install and add it to PATH.',
    );
    process.exit(1);
}

function port(name, fallback) {
    const value = Number(process.env[name] ?? fallback);
    if (!Number.isInteger(value) || value < 1024 || value > 65535) {
        throw new Error(`${name} must be a port between 1024 and 65535.`);
    }
    return String(value);
}

const httpsPort = port('LARA_DEV_HTTPS_PORT', 8443);
const appPort = port('LARA_DEV_APP_PORT', 8000);
const vitePort = port('LARA_DEV_VITE_PORT', 5173);
if (new Set([httpsPort, appPort, vitePort]).size !== 3) {
    throw new Error('Caddy, Laravel, and Vite need distinct ports.');
}

const origin = `https://localhost:${httpsPort}`;
Object.assign(process.env, {
    LARA_DEV_HTTPS_PORT: httpsPort,
    LARA_DEV_VITE_PORT: vitePort,
    APP_URL: origin,
    SERVER_HOST: '127.0.0.1',
    SERVER_PORT: appPort,
    SESSION_SECURE_COOKIE: 'true',
    LARA_LAN_TRUST_LOOPBACK_PROXY: 'true',
});

console.log(`Lara LAN developer URL: ${origin}`);
const { result } = concurrently(
    [
        { command: 'caddy run --config Caddyfile.dev --adapter caddyfile', name: 'caddy', prefixColor: 'cyan' },
        { command: 'npm run dev:server', name: 'server', prefixColor: 'blue' },
        { command: 'npm run dev:queue', name: 'queue', prefixColor: 'green' },
        { command: 'npm run dev:vite', name: 'vite', prefixColor: 'magenta' },
    ],
    { killOthersOn: ['failure', 'success'] },
);

await result.catch(() => {
    process.exitCode = 1;
});
