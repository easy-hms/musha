import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { chromium, webkit } from '@playwright/test';

const root = mkdtempSync(join(tmpdir(), 'lara-lan-native-smoke-'));
const home = join(root, 'home');
const archive = process.argv[2] ?? '.agents/artifacts/lara-lan-macos-arm64.pkg';
const browserType = process.argv[3] === 'webkit' ? webkit : chromium;
let launcher, finished, backendPID;

function command(executable, args) {
    return execFileSync(executable, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

async function start(bundle) {
    backendPID = undefined;
    launcher = spawn(join(bundle, 'Contents/MacOS/LaraLAN'), ['--no-browser'], {
        env: { ...process.env, CFFIXED_USER_HOME: home },
        stdio: 'ignore',
    });
    finished = once(launcher, 'close');
    const deadline = Date.now() + 18_000;
    while (Date.now() < deadline && launcher.exitCode === null) {
        try {
            const children = command('pgrep', ['-P', String(launcher.pid)]).split(/\s+/).join(',');
            const listeners = command('lsof', ['-anP', '-p', children, '-iTCP', '-sTCP:LISTEN', '-Fpn']);
            const match = listeners.match(/^p(\d+)[\s\S]*?^n(127\.0\.0\.1:\d+)$/m);
            if (match) {
                backendPID = Number(match[1]);
                return `http://${match[2]}`;
            }
        } catch {}
        await setTimeout(200);
    }
    assert.fail('The package did not start its loopback server');
}

async function stop(endpoint) {
    process.kill(backendPID, 'SIGTERM');
    const deadline = Date.now() + 5_000;
    while (Date.now() < deadline) {
        try { await fetch(`${endpoint}/up`, { signal: AbortSignal.timeout(1500) }); }
        catch {
            launcher.kill('SIGTERM');
            await finished;
            return;
        }
        await setTimeout(100);
    }
    assert.fail('The backend did not stop on SIGTERM');
}

try {
    mkdirSync(home);
    const expanded = join(root, 'expanded');
    command('pkgutil', ['--expand-full', archive, expanded]);
    const bundle = command('find', [expanded, '-type', 'd', '-name', 'Lara LAN.app']);
    assert.ok(bundle.startsWith(expanded));
    command('codesign', ['--verify', '--deep', '--strict', bundle]);
    const endpoint = await start(bundle);
    const directory = join(home, 'Library/Application Support/Lara LAN Desktop');
    assert.ok(existsSync(join(directory, 'storage/database.sqlite')));
    assert.equal(statSync(join(directory, '.env')).mode & 0o077, 0);
    const setup = await fetch(`${endpoint}/setup`);
    assert.equal(setup.status, 200);
    assert.match(await setup.text(), /features\/users\/setup\/page/);
    assert.equal((await fetch(`${endpoint}/clinic-sign-in.svg`)).status, 200);
    const browser = await browserType.launch();
    try {
        const page = await browser.newPage();
        const failures = [];
        page.on('pageerror', (error) => failures.push(error.message));
        page.on('requestfailed', (request) => failures.push(`${request.url()} ${request.failure()?.errorText}`));
        page.on('response', (response) => { if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`); });
        await page.goto(`${endpoint}/setup`);
        try {
            await page.getByRole('heading', { name: 'Set up your clinic' }).waitFor({ timeout: 6000 });
        } catch (error) {
            console.error(failures, (await page.locator('head').innerHTML()).slice(0, 1500));
            throw error;
        }
        await page.goto(`${endpoint}/login`);
        await page.getByRole('heading', { name: 'Log in to your account' }).waitFor({ timeout: 6000 });
        assert.deepEqual(failures, []);
        const token = command('ps', ['eww', '-p', String(backendPID)]).match(/\bLARA_LAN_SETUP_TOKEN=([a-f\d]{64})\b/)?.[1];
        assert.ok(token, 'Disposable native backend did not receive a setup token');
        await page.goto(`${endpoint}/setup#${token}`);
        await page.getByLabel('Clinic name').fill('Synthetic Native Clinic');
        await page.getByLabel('Your full name').fill('Synthetic Native Admin');
        await page.getByLabel('Email address').fill('native-admin@example.test');
        await page.getByLabel('Password', { exact: true }).fill('synthetic-native-password-42');
        await page.getByLabel('Confirm password').fill('synthetic-native-password-42');
        const [submitted] = await Promise.all([
            page.waitForResponse((response) => new URL(response.url()).pathname === '/setup' && response.request().method() === 'POST', { timeout: 6000 }),
            page.getByRole('button', { name: 'Create clinic and continue' }).click(),
        ]);
        assert.ok([302, 303].includes(submitted.status()), `Packaged setup POST returned ${submitted.status()}`);
        try {
            await page.getByRole('heading', { name: 'Staff accounts' }).waitFor({ timeout: 6000 });
        } catch (error) {
            console.error(failures, (await page.locator('body').innerText()).slice(0, 1500));
            throw error;
        }
    } finally { await browser.close(); }
    await stop(endpoint);
    const marker = join(directory, 'storage/desktop-build');
    const build = readFileSync(marker, 'utf8');
    const backup = join(directory, 'storage/backups', `before-desktop-build-${build}.sqlite`);
    assert.ok(!existsSync(backup), 'A fresh install should not need a migration backup');
    writeFileSync(marker, String(Number(build) - 1));
    const upgraded = await start(bundle);
    assert.equal(readFileSync(marker, 'utf8'), build);
    assert.equal(statSync(backup).mode & 0o077, 0);
    assert.equal(command('sqlite3', [backup, 'PRAGMA integrity_check;']), 'ok');
    const admin = "SELECT email FROM users WHERE email = 'native-admin@example.test';";
    assert.equal(command('sqlite3', [backup, admin]), 'native-admin@example.test');
    assert.equal(command('sqlite3', [join(directory, 'storage/database.sqlite'), admin]), 'native-admin@example.test');
    await stop(upgraded);
    console.log(`Native package verified in ${browserType.name()}: first-admin setup, backend shutdown, and a private SQLite snapshot on build change.`);
} finally {
    if (launcher && launcher.exitCode === null && launcher.signalCode === null) {
        launcher.kill('SIGKILL');
        await finished;
        if (backendPID) {
            try { process.kill(backendPID, 'SIGKILL'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
        }
    }
    rmSync(root, { recursive: true, force: true });
}
