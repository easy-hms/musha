import { spawnSync } from 'node:child_process';
import concurrently from 'concurrently';
import { developmentPorts } from '../../tooling/dev/ports.mjs';

if (spawnSync('caddy', ['version'], { stdio: 'ignore' }).status !== 0) {
    console.error(
        'Caddy is required for local HTTPS. Install it from https://caddyserver.com/docs/install and add it to PATH.',
    );
    process.exit(1);
}

const { https: httpsPort, app: appPort, vite: vitePort } = developmentPorts();

const origin = `https://localhost:${httpsPort}`;
Object.assign(process.env, {
    EASY_HMS_MUSHA_DEV_HTTPS_PORT: httpsPort,
    EASY_HMS_MUSHA_DEV_VITE_PORT: vitePort,
    APP_URL: origin,
    SERVER_HOST: '127.0.0.1',
    SERVER_PORT: appPort,
    SESSION_SECURE_COOKIE: 'true',
    EASY_HMS_MUSHA_TRUST_LOOPBACK_PROXY: 'true',
});

console.log(`Easy HMS Musha developer URL: ${origin}`);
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
