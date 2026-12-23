import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clinicVersion as version } from './clinic-payload.mjs';

assert.match(version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/, 'Expected a stable app version');
const lockfile = JSON.parse(readFileSync(new URL('../../package-lock.json', import.meta.url), 'utf8'));
assert.equal(lockfile.packages['apps/web'].version, version, 'The lockfile must record the app workspace version');
