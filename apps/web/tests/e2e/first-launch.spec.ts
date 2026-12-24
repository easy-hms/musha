import { expect, test } from './clinic';
import { button } from './workflows';

test.use({ freshClinic: true });

test('[AUTH-05] first launch creates the clinic and signs in the first administrator', async ({ page, clinic }) => {
    const token = clinic.setupToken;
    if (!token) throw new Error('The first-launch fixture did not supply a setup token');
    await page.goto('/setup');
    await expect(page.getByText(/Open Easy HMS Musha on this computer/)).toBeVisible();
    await expect(button(page, 'Create clinic and continue')).toHaveCount(0);
    await page.goto('/login');
    await page.goto(`/setup#${token}`);
    await expect(page).toHaveURL(`${clinic.origin}/setup`);
    await button(page, 'Create clinic and continue').click();
    await expect(page.getByRole('alert')).toContainText('Clinic name');
    await page.getByLabel('Clinic name').fill('Synthetic Optometry');
    await expect(page.getByLabel('Clinic timezone')).toHaveValue(clinic.clock.timezone);
    await page.getByLabel('Your full name').fill('Synthetic First Admin');
    await page.getByLabel('Email address').fill('first-admin@clinic.example.test');
    await page.getByLabel('Password', { exact: true }).fill(clinic.password);
    await page.getByLabel('Confirm password').fill(clinic.password);
    const abortSetup = (route: import('@playwright/test').Route) => route.abort('connectionrefused');
    await page.route('**/setup', abortSetup);
    await button(page, 'Create clinic and continue').click();
    await expect(page.getByRole('alert')).toContainText('Could not reach Easy HMS Musha');
    await page.unroute('**/setup', abortSetup);
    await button(page, 'Create clinic and continue').click();
    await expect(page).toHaveURL(/\/administration\/staff$/);
    await expect(page.getByRole('heading', { name: 'Staff accounts' })).toBeVisible();
    await expect(page.getByText('Synthetic Optometry', { exact: true })).toBeVisible();
    await expect(button(page, 'Import CSV')).toBeVisible();
    expect((await page.request.get('/setup', { maxRedirects: 0 })).status()).toBe(302);
});
