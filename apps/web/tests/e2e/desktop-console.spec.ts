import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';

test('[DESK-01] the host console confirms downtime and keeps update notes as text', async ({ page }) => {
    const requests: string[] = [];
    let running = true;
    await page.exposeFunction('invokeDesktopTest', (command: string, args: { version?: string }) => {
        if (command === 'status') {
            return {
                status: running ? 'online' : 'stopped',
                detail: running
                    ? 'The clinic server is running on this computer.'
                    : 'Start the server to open the clinic.',
                running,
                localUrl: running ? 'http://127.0.0.1:8000' : null,
                staffUrl: 'https://clinic.home.arpa',
                lastBackup: null,
                version: '0.1.0',
                updatesEnabled: true,
            };
        }
        requests.push(command);
        if (command === 'stop') running = false;
        if (command === 'check_update') return { version: '0.2.0', notes: '<strong>Maintenance update</strong>' };
        if (command === 'install_update') expect(args.version).toBe('0.2.0');
        return null;
    });
    await page.addInitScript(() => {
        const launcher = window as typeof window & {
            invokeDesktopTest: (command: string, args: unknown) => unknown;
            __TAURI__: { core: { invoke: (command: string, args: unknown) => unknown } };
        };
        launcher.__TAURI__ = { core: { invoke: (command, args) => launcher.invokeDesktopTest(command, args) } };
    });
    const assets = new URL('../../../desktop/ui/', import.meta.url);
    await page.route('https://launcher.example.test/**', async (route) => {
        const path = new URL(route.request().url()).pathname;
        const file = path === '/' ? 'index.html' : path.slice(1);
        if (!['index.html', 'console.css', 'console.js'].includes(file)) return route.abort();
        await route.fulfill({ path: fileURLToPath(new URL(file, assets)) });
    });

    await page.goto('https://launcher.example.test/');
    await expect(page.getByText('Online', { exact: true })).toBeVisible();
    await expect(page.getByText('On this host: http://127.0.0.1:8000')).toBeVisible();
    await expect(page.getByText('https://clinic.home.arpa', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Copy staff link' }).click();
    await expect(page.getByText('HTTPS staff link copied.')).toBeVisible();
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    const stop = page.getByRole('dialog', { name: 'Stop the clinic server?' });
    await expect(stop.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(stop).toHaveCount(0);
    expect(requests).not.toContain('stop');

    await page
        .locator('summary')
        .filter({ hasText: /^Updates/ })
        .click();
    await page.getByRole('button', { name: 'Check for updates' }).click();
    await expect(page.getByText('<strong>Maintenance update</strong>', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Install update', exact: true }).click();
    const install = page.getByRole('dialog', { name: 'Install this update?' });
    await expect(install.getByText(/back up SQLite/)).toBeVisible();
    expect(requests).not.toContain('install_update');
    await install.getByRole('button', { name: 'Install update' }).click();
    await expect.poll(() => requests.filter((command) => command === 'install_update').length).toBe(1);
});
