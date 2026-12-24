import inertia from '@inertiajs/vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import laravel from 'laravel-vite-plugin';
import { readFileSync } from 'node:fs';
import { defineConfig, lazyPlugins } from 'vite-plus';

const httpsPort = process.env.EASY_HMS_MUSHA_DEV_HTTPS_PORT;

export default defineConfig(({ command, isSsrBuild }) => ({
    lint: {
        ignorePatterns: ['public/**', 'bootstrap/ssr/**', 'storage/**'],
        options: { denyWarnings: true, typeAware: true, typeCheck: true },
    },
    fmt: {
        printWidth: 120,
        tabWidth: 4,
        singleQuote: true,
        ignorePatterns: ['**/*.md', 'platform/views/**'],
    },
    plugins: lazyPlugins(() => [
        laravel({
            input: ['app.css', 'app.tsx'],
            refresh: false,
            detectTls: false,
        }),
        inertia({ ssr: 'app.tsx' }),
        react(),
        tailwindcss(),
        {
            name: 'instrument-sans-license',
            apply: 'build',
            generateBundle() {
                this.emitFile({
                    type: 'asset',
                    fileName: 'licenses/instrument-sans.txt',
                    source: readFileSync(new URL(import.meta.resolve('@fontsource-variable/instrument-sans/LICENSE'))),
                });
            },
        },
    ]),
    base: command === 'serve' && httpsPort ? '/__vite/' : undefined,
    ssr: isSsrBuild ? { noExternal: true } : undefined,
    server: {
        host: '127.0.0.1',
        ...(httpsPort && {
            origin: `https://localhost:${httpsPort}`,
            port: Number(process.env.EASY_HMS_MUSHA_DEV_VITE_PORT ?? 5173),
            strictPort: true,
            ws: { protocol: 'wss', clientPort: Number(httpsPort) },
        }),
        fs: {
            deny: [
                '.env',
                '.env.*',
                '*.{crt,pem,key,p12,pfx,cer,der}',
                '.npmrc',
                '.yarnrc.yml',
                '**/.git/**',
                '**/storage/**',
            ],
        },
        watch: { ignored: ['**/storage/**'] },
    },
}));
