import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
assert.match(version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/, 'Expected a stable app version');

const plistPath = new URL('mac/Info.plist', import.meta.url);
const plist = readFileSync(plistPath, 'utf8');
const shortVersion = /(<key>CFBundleShortVersionString<\/key>\s*<string>)([^<]+)(<\/string>)/;
const buildVersion = /(<key>CFBundleVersion<\/key>\s*<string>)([1-9]\d*)(<\/string>)/;
const currentVersion = plist.match(shortVersion)?.[2];
const currentBuild = plist.match(buildVersion)?.[2];
assert.ok(currentVersion && currentBuild, 'Expected version and build entries in the macOS plist');

if (process.argv.includes('--check')) {
    assert.equal(currentVersion, version, 'The macOS package and the app workspace must have the same version');
    const lockfile = JSON.parse(readFileSync(new URL('../../../package-lock.json', import.meta.url), 'utf8'));
    assert.equal(lockfile.packages['apps/web'].version, version, 'The lockfile must record the app workspace version');
} else if (currentVersion !== version) {
    const nextBuild = Number(currentBuild) + 1;
    assert.ok(Number.isSafeInteger(nextBuild), 'Expected a safe macOS build number');
    writeFileSync(
        plistPath,
        plist
            .replace(shortVersion, (_, opening, previous, closing) => `${opening}${version}${closing}`)
            .replace(buildVersion, (_, opening, previous, closing) => `${opening}${nextBuild}${closing}`),
    );
}
