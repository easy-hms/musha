import { expect, test } from './clinic';
import { prepareQuote } from './clinic-api';
import { book, button, link, register } from './workflows';

test('[STOCK-01, HOME-01] overview links to clinic work and admin stock reconciliation', async ({
    clinicianPage: page,
    pageAs,
}) => {
    const patient = await register(page, 'OverviewBooking');
    const day = await book(page, patient);
    const lastDay = await book(page, patient, 6);
    const outsideWeek = await book(page, patient, 7);
    const visit = await prepareQuote(page.context(), 'OverviewBalance');
    await link(page, 'Overview').click();
    await expect(page.getByRole('heading', { name: 'Clinic overview' })).toBeVisible();
    const appointments = page.getByRole('region', { name: 'Today’s appointments' });
    await expect(appointments.getByText('1', { exact: true })).toBeVisible();
    await expect(link(page, 'Open today’s schedule')).toHaveAttribute('href', `/appointments?day=${day}`);
    const outlook = page.getByRole('region', { name: 'Appointments over the next 7 days' });
    await expect(outlook.getByRole('link')).toHaveCount(7);
    await expect(outlook.getByRole('link', { name: /: 0 appointments$/ })).toHaveCount(5);
    await expect(outlook.locator(`[href="/appointments?day=${outsideWeek}"]`)).toHaveCount(0);
    const lastDayLink = outlook.getByRole('link', { name: /: 1 appointment$/ }).last();
    await expect(lastDayLink).toHaveAttribute('href', `/appointments?day=${lastDay}`);
    await lastDayLink.press('Enter');
    await expect(page).toHaveURL(`/appointments?day=${lastDay}`);
    await link(page, 'Overview').click();
    await expect(link(page, 'Open visit queue')).toHaveAttribute('href', '/visits');
    await expect(link(page, 'Open lab queue')).toHaveAttribute('href', '/lab');
    await expect(page.getByRole('heading', { name: 'Low-stock frames' })).toHaveCount(0);
    await page.getByRole('link', { name: /^Invoice #/ }).click();
    await expect(page).toHaveURL(`${visit}/dispensing-billing?section=invoice`);
    await expect(page.getByRole('heading', { name: /^Invoice #/ })).toBeVisible();

    const admin = await pageAs('admin');
    await admin.goto('/administration/catalog');
    await link(admin, 'Manage stock for Synthetic Frame').click();
    await expect(admin.getByRole('heading', { name: 'Synthetic Frame stock' })).toBeVisible();
    expect((await page.goto(admin.url()))?.status()).toBe(403);
    await admin.getByLabel('Movement type').selectOption('adjustment');
    await admin.getByLabel('Units to add or remove').fill('3');
    await admin.getByLabel('Reason', { exact: true }).fill('Supplier delivery');
    await button(admin, 'Record movement').click();
    await expect(admin.getByText('4 on hand (+3) · 0 reserved (0)')).toBeVisible();
    await admin.getByLabel('Movement type').selectOption('count');
    await admin.getByLabel('Counted units (including reserved frames)').fill('2');
    await admin.getByLabel('Reason', { exact: true }).fill('Physical recount');
    await button(admin, 'Record movement').click();
    await expect(admin.getByText('2 on hand (-2) · 0 reserved (0)')).toBeVisible();
    await expect(admin.getByText('Supplier delivery')).toBeVisible();
    await admin.getByLabel('Available units threshold').fill('2');
    await button(admin, 'Save threshold').click();
    await expect(admin.getByText('Low-stock threshold saved.')).toBeVisible();
    await link(admin, 'Overview').click();
    await expect(admin.getByRole('region', { name: 'Low-stock frames' }).getByText('1', { exact: true })).toBeVisible();
    await link(admin, 'Review low stock').click();
    await expect(admin.getByRole('row').filter({ hasText: 'Synthetic Frame' })).toBeVisible();
    await expect(admin.getByRole('row').filter({ hasText: 'Synthetic Lenses' })).toHaveCount(0);
});

test('[DISP-04] lens pricing uses issued optics and snapshots the reviewed total', async ({
    clinicianPage: page,
    pageAs,
}) => {
    const admin = await pageAs('admin');
    await admin.goto('/administration/catalog');
    await link(admin, 'Manage pricing for Synthetic Lenses').click();
    await expect(admin.getByRole('heading', { name: 'Synthetic Lenses pricing' })).toBeVisible();
    expect((await page.goto(admin.url()))?.status()).toBe(403);
    const setBand = async (sphere: string, price: string) => {
        await admin.getByLabel('Maximum sphere').fill(sphere);
        await admin.getByLabel('Maximum cylinder').fill('0');
        await admin.getByLabel('Band price (EUR)').fill(price);
        await button(admin, 'Save price band').click();
        await expect(admin.getByText(new RegExp(`up to ${Number(sphere).toFixed(2)} sphere`))).toBeVisible();
        await expect(admin.getByLabel('Maximum sphere')).toHaveValue('');
    };
    await setBand('0', '65');
    const visit = await prepareQuote(page.context(), 'OpticalBands');
    await page.goto(`${visit}/dispensing-billing`);
    await expect(page.getByText('Catalog items unavailable')).toBeVisible();
    await setBand('0.25', '70');
    await admin.getByLabel('Surcharge (EUR)').fill('12.50');
    await button(admin, 'Save surcharge').click();
    await expect(admin.getByText('Tint surcharge saved.')).toBeVisible();
    await page.reload();
    await page.getByLabel('Frame', { exact: true }).selectOption({ index: 1 });
    await page.getByLabel('Lens package', { exact: true }).selectOption({ index: 1 });
    await page.locator('summary').filter({ hasText: 'Fitting & lens finishes' }).click();
    await page.getByLabel('Tint', { exact: true }).fill('Brown');
    await button(page, 'Save draft quote').click();
    await expect(page.getByText('Includes EUR 12.50 tint surcharge')).toBeVisible();
    await expect(page.getByText('EUR 122.50', { exact: true })).toBeVisible();
    await setBand('0.25', '99');
    await button(page, 'Confirm order').click();
    await expect(page.getByRole('heading', { name: /^Confirmed order #/ })).toBeVisible();
    await expect(page.getByText('EUR 122.50', { exact: true }).first()).toBeVisible();
    await page.goto(`${visit}/dispensing-billing?section=invoice`);
    await expect(page.getByText('EUR 202.50', { exact: true }).first()).toBeVisible();
});
