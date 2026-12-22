import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
    testDir: './tests/e2e',
    globalSetup: './tests/e2e/build-host.ts',
    outputDir: '../../.agents/artifacts/playwright-results',
    fullyParallel: true,
    forbidOnly: Boolean(process.env.CI),
    workers: 2,
    timeout: 60_000,
    projects: [
        { name: 'chromium', testIgnore: '**/*.webkit.spec.ts', use: { ...devices['Desktop Chrome'] } },
        { name: 'webkit', testMatch: '**/*.webkit.spec.ts', use: { ...devices['Desktop Safari'] } },
    ],
    use: {
        actionTimeout: 8_000,
        locale: 'en-GB',
        timezoneId: 'UTC',
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
});
