import type { Page } from '@playwright/test';
import { expect } from './clinic';

export function button(page: Page, name: string) {
    return page.getByRole('button', { name, exact: true });
}

export function link(page: Page, name: string) {
    return page.getByRole('link', { name, exact: true });
}

export async function register(page: Page, lastName: string) {
    await page.goto('/patients/new');
    await page.getByLabel('First name', { exact: true }).fill('Synthetic');
    await page.getByLabel('Last name', { exact: true }).fill(lastName);
    await page.getByLabel('Date of birth', { exact: true }).fill('1989-03-12');
    await button(page, 'Register patient').click();
    await expect(page).toHaveURL(/\/patients\/[0-9a-f-]{36}$/);
    return new URL(page.url()).pathname;
}

export async function book(page: Page, patient: string, daysAhead = 0) {
    await page.goto(`${patient}/appointments/new`);
    const field = page.getByLabel('Date and time');
    await expect(field).toBeVisible();
    const localDate = (await field.getAttribute('min'))?.slice(0, 10);
    if (!localDate) throw new Error('Missing clinic-local minimum date');
    const date = new Date(`${localDate}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + daysAhead);
    const day = date.toISOString().slice(0, 10);
    await field.fill(`${day}T23:59`);
    await button(page, 'Schedule appointment').click();
    await expect(page).toHaveURL(new RegExp(`${patient}$`));
    return day;
}

export async function finalizeExam(page: Page) {
    await expect(button(page, 'Review exam')).toBeDisabled();
    await page.getByLabel('Chief complaint').fill('Synthetic distance blur');
    await page.getByText('Vision & refraction', { exact: true }).click();
    await page.getByText('Subjective refraction', { exact: true }).click();
    await page
        .getByRole('group', { name: 'Right eye (OD)' })
        .filter({ visible: true })
        .getByLabel('Sphere (D)')
        .fill('0');
    await button(page, 'Save draft').click();
    await expect(page.getByText('Exam draft saved.', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Chief complaint')).toHaveValue('Synthetic distance blur');
    await button(page, 'Review exam').click();
    await button(page, 'Finalize exam').click();
    await expect(button(page, 'Complete consultation')).toBeVisible();
    await button(page, 'Complete consultation').click();
    await expect(page.getByText('Consultation completed.', { exact: true })).toBeVisible();
}

export async function issuePrescription(page: Page, visit: string) {
    await page.goto(`${visit}/prescription`);
    const right = page.getByRole('group', { name: 'Right eye (OD)' }).getByLabel('Sphere (D)');
    await expect(right).toHaveValue('0.00');
    await expect(page.getByRole('group', { name: 'Left eye (OS)' }).getByLabel('Sphere (D)')).toHaveValue('');
    await right.fill('-0.25');
    await button(page, 'Review prescription').click();
    await button(page, 'Issue prescription').click();
    await expect(page.getByRole('heading', { name: /^Issued prescription #/ })).toBeVisible();
}

export async function createInvoice(page: Page, visit: string) {
    await page.goto(`${visit}/dispensing-billing`);
    await page.getByLabel('Currency', { exact: true }).selectOption('EUR');
    await page.getByLabel(/Consultation fee/).fill('80');
    await button(page, 'Create invoice').click();
    await expect(page.getByRole('heading', { name: /^Invoice #/ })).toBeVisible();
}

export async function makeQuote(page: Page) {
    await page.getByLabel('Frame', { exact: true }).selectOption({ index: 1 });
    await page.getByLabel('Lens package', { exact: true }).selectOption({ index: 1 });
    await page.locator('summary').filter({ hasText: 'Fitting & lens finishes' }).click();
    await page
        .getByRole('group', { name: 'Right eye (OD)' })
        .getByLabel('Monocular PD (mm)', { exact: true })
        .fill('32.25');
    await page.getByLabel('Coating', { exact: true }).fill('Synthetic anti-reflective');
    await button(page, 'Save draft quote').click();
    await expect(page.getByRole('heading', { name: 'Review draft quote' })).toBeVisible();
    await expect(page.getByText('32.25', { exact: true })).toBeVisible();
    await button(page, 'Confirm order').click();
    await expect(page.getByRole('heading', { name: /^Confirmed order #/ })).toBeVisible();
}

export async function pay(page: Page, amount: string) {
    await page.getByLabel('Cash received (EUR)', { exact: true }).fill(amount);
    await button(page, 'Record cash payment').click();
}

export async function applyQueueFilters(page: Page, path: '/visits/query' | '/lab/query') {
    const [response] = await Promise.all([
        page.waitForResponse(
            (response) => new URL(response.url()).pathname === path && response.request().method() === 'POST',
            { timeout: 8000 },
        ),
        button(page, 'Apply filters').click(),
    ]);
    expect(response.ok(), `Queue request to ${path}`).toBe(true);
}
