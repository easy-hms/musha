import assert from 'node:assert/strict';
import { test } from 'node:test';
import { developmentPorts } from './ports.mjs';

test('development and doctor use the same default and overridden ports', () => {
    assert.deepEqual(developmentPorts({}), { https: 8443, app: 8000, vite: 5173 });
    assert.deepEqual(developmentPorts({ EASY_HMS_LOCAL_DEV_APP_PORT: '8100' }), { https: 8443, app: 8100, vite: 5173 });
});

test('reject invalid or conflicting ports without echoing the supplied value', () => {
    assert.throws(() => developmentPorts({ EASY_HMS_LOCAL_DEV_APP_PORT: 'private-value' }), {
        message: 'EASY_HMS_LOCAL_DEV_APP_PORT must be a port between 1024 and 65535.',
    });
    assert.throws(() => developmentPorts({ EASY_HMS_LOCAL_DEV_APP_PORT: '8443' }), /need distinct ports/);
});
