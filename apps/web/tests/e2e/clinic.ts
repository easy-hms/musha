import { expect, test as runner, type BrowserContext, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { authenticate, type Role } from './clinic-api';
import { defaultClinicClock, withClinic, type Clinic, type ClinicClock } from './clinic-host';

type ClinicFixtures = {
    clinic: Clinic;
    clinicClock: ClinicClock;
    freshClinic: boolean;
    clinicianPage: Page;
    pageAs: (role: Role) => Promise<Page>;
    watchPage: (page: Page) => void;
};

export const test = runner.extend<ClinicFixtures>({
    clinicClock: [defaultClinicClock, { option: true }],
    freshClinic: [false, { option: true }],
    clinic: async ({ playwright, clinicClock, freshClinic }, use, info) => {
        await withClinic(
            clinicClock,
            freshClinic,
            async (clinic) => {
                const health = await playwright.request.newContext({ baseURL: clinic.origin });
                try {
                    expect((await health.get('/up')).ok(), 'Synthetic clinic health endpoint').toBe(true);
                } finally {
                    await health.dispose();
                }
                await use(clinic);
            },
            async (log) => {
                if (info.status !== info.expectedStatus)
                    await info.attach('clinic-server', { body: log, contentType: 'text/plain' });
            },
        );
    },
    baseURL: async ({ clinic }, use) => {
        await use(clinic.origin);
    },
    watchPage: async ({ browserName, clinic }, use, info) => {
        const errors: string[] = [];
        const requests: string[] = [];
        const pages = new Map<Page, string>();
        const path = (url: string) => new URL(url).pathname;
        const record = (url: string, method: string, outcome: string) => {
            if (new URL(url).origin !== clinic.origin) return;
            if (requests.length >= 25) requests.shift();
            requests.push(`${method} ${path(url)} → ${outcome}`);
        };
        const watch = (page: Page) => {
            pages.set(page, path(page.url()));
            page.on('framenavigated', (frame) => {
                if (frame === page.mainFrame()) pages.set(page, path(frame.url()));
            });
            page.on('pageerror', (error) => errors.push(`${path(page.url())}: ${error.message}`));
            page.on('response', (response) => {
                if (response.status() >= 400)
                    record(response.url(), response.request().method(), String(response.status()));
            });
            page.on('requestfailed', (request) => {
                const error = request.failure()?.errorText;
                if (error && !/ERR_ABORTED|cancelled/i.test(error)) record(request.url(), request.method(), error);
            });
        };
        await use(watch);
        if (errors.length || info.status !== info.expectedStatus) {
            await info.attach('clinic-diagnostics', {
                contentType: 'application/json',
                body: JSON.stringify(
                    {
                        deliveryRules: info.title.match(/^\[([A-Z\d, -]+)\]/)?.[1].split(', '),
                        browser: browserName,
                        clinicClock: clinic.clock,
                        openPages: [...pages.values()],
                        failedRequests: requests,
                        pageErrors: errors,
                    },
                    null,
                    2,
                ),
            });
        }
        expect(errors, `Uncaught ${browserName} errors`).toEqual([]);
    },
    page: async ({ page, watchPage }, use) => {
        watchPage(page);
        await use(page);
    },
    clinicianPage: async ({ page, clinic }, use) => {
        await authenticate(page.context(), clinic, 'clinician');
        await use(page);
    },
    pageAs: async ({ browser, clinic, watchPage }, use) => {
        const contexts: BrowserContext[] = [];
        try {
            await use(async (role) => {
                const context = await browser.newContext({
                    baseURL: clinic.origin,
                    locale: 'en-GB',
                    timezoneId: clinic.clock.timezone,
                });
                contexts.push(context);
                context.on('page', watchPage);
                await authenticate(context, clinic, role);
                return context.newPage();
            });
        } finally {
            await Promise.all(contexts.map((context) => context.close()));
        }
    },
});

export { expect };

export async function signIn(page: Page, clinic: Clinic, role: Role, path = '/visits') {
    await page.goto(`${clinic.origin}${path}`);
    await page.getByLabel('Email address').fill(`${role}@clinic.example.test`);
    await page.getByLabel('Password', { exact: true }).fill(clinic.password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(`${clinic.origin}${path}`);
}

export async function accessibility(page: Page) {
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(({ target }) => target) }))).toEqual([]);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
