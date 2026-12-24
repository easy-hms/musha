import { expect, test, type BrowserContext } from '@playwright/test';
import type { Clinic } from './clinic-host';

export type Role = 'staff' | 'clinician' | 'admin';

async function postRedirect(context: BrowserContext, path: string, data: Record<string, unknown>) {
    const { cookies } = await context.request.storageState();
    const token = cookies.find((cookie) => cookie.name === 'XSRF-TOKEN');
    if (!token) throw new Error('The clinic did not issue a CSRF cookie');
    const response = await context.request.post(path, {
        data,
        headers: { 'X-XSRF-TOKEN': decodeURIComponent(token.value), Accept: 'application/json' },
        maxRedirects: 0,
    });
    expect([302, 303], `Expected a redirect from POST ${path}, got ${response.status()}`).toContain(response.status());
    const location = response.headers().location;
    if (!location) throw new Error(`POST ${path} did not return a location`);
    return new URL(location, response.url()).pathname;
}

export async function authenticate(context: BrowserContext, clinic: Clinic, role: Role) {
    await test.step(`Start a synthetic ${role} session through the login endpoint`, async () => {
        const endpoint = `${clinic.origin}/login`;
        expect((await context.request.get(endpoint)).ok()).toBe(true);
        expect(
            await postRedirect(context, endpoint, { email: `${role}@clinic.example.test`, password: clinic.password }),
        ).toBe('/visits');
    });
}

export async function prepareVisit(context: BrowserContext, lastName: string, options: { recallDate?: string } = {}) {
    return test.step(`Prepare a finalized visit for Synthetic ${lastName}`, async () => {
        const visit = await postRedirect(context, '/patients', {
            firstName: 'Synthetic',
            lastName,
            birthDate: '1989-03-12',
            intent: 'check_in',
        });
        expect(visit).toMatch(/^\/visits\/[0-9a-f-]{36}$/);
        expect(
            await postRedirect(context, `${visit}/exam`, {
                intent: 'finalize',
                examVersion: 1,
                chiefComplaint: 'Synthetic distance blur',
                recallDate: options.recallDate,
                readings: [{ kind: 'subjective', eye: 'right', sphere: '0' }],
            }),
        ).toBe(visit);
        expect(await postRedirect(context, `${visit}/complete-consultation`, { version: 1 })).toBe(visit);
        return visit;
    });
}

export async function prepareQuote(context: BrowserContext, lastName: string) {
    const visit = await prepareVisit(context, lastName);
    return test.step('Issue the prerequisite prescription and invoice', async () => {
        expect(
            await postRedirect(context, `${visit}/prescription`, {
                version: 0,
                intent: 'issue',
                right: { sphere: '-0.25' },
            }),
        ).toBe(`${visit}/prescription`);
        expect(await postRedirect(context, `${visit}/invoice`, { amount: '80', currency: 'EUR' })).toBe(
            `${visit}/invoice`,
        );
        return visit;
    });
}
