import { expect, test } from './clinic';
import { prepareQuote } from './clinic-api';
import { button, link } from './workflows';

test('[AUTH-03] admin provisions and revokes a clinic staff account', async ({ page, pageAs, clinic }) => {
    const staff = await pageAs('staff');
    expect((await staff.goto('/administration/staff'))?.status()).toBe(403);
    const admin = await pageAs('admin');
    await admin.goto('/visits');
    await link(admin, 'Staff accounts').click();
    await button(admin, 'New staff account').click();
    const create = admin.getByRole('dialog', { name: 'Create staff account' });
    await expect(create).toBeVisible();
    await create.getByLabel('Staff name').fill('Synthetic New Reception');
    const email = 'new-reception@clinic.example.test';
    await create.getByLabel('Staff email').fill(email);
    await admin.getByLabel('Initial password').fill(clinic.password);
    await button(admin, 'Create account').click();
    await expect(admin.getByText('Staff account created.', { exact: true })).toBeVisible();
    const nameHeader = admin.getByRole('columnheader', { name: 'Name' });
    const names = () => admin.locator('tbody tr td:first-child').allTextContents();
    const ordered = (values: string[]) => [...values].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
    await nameHeader.getByRole('button').click();
    await expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');
    expect(await names()).toEqual(ordered(await names()));
    await nameHeader.getByRole('button').click();
    await expect(nameHeader).toHaveAttribute('aria-sort', 'descending');
    expect(await names()).toEqual(ordered(await names()).reverse());

    await page.goto('/login');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(clinic.password);
    await button(page, 'Sign in').click();
    await expect(page).toHaveURL(/\/visits$/);
    const account = admin.getByRole('row').filter({ hasText: email });
    await button(admin, 'Search and filter staff').click();
    await admin.getByLabel('Staff email', { exact: true }).fill('new-reception');
    await admin.getByLabel('Account status').selectOption('active');
    await button(admin, 'Apply filters').click();
    await expect(admin.getByRole('row')).toHaveCount(2);
    await button(admin, 'Clear filters').click();
    const actions = account.getByRole('button', { name: 'Actions for Synthetic New Reception' });
    await actions.click();
    await admin.getByRole('menuitem', { name: 'Disable account' }).click();
    await expect(account.getByText('Disabled', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(/\/login$/);
    await actions.click();
    await expect(admin.getByRole('menuitem', { name: 'Get password reset link' })).toHaveCount(0);
    await expect(admin.getByRole('menuitem', { name: 'Revoke sessions' })).toHaveCount(0);
    await admin.getByRole('menuitem', { name: 'Enable account' }).click();
    await expect(account.getByText('Active', { exact: true })).toBeVisible();
    await page.goto('/visits');
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(clinic.password);
    await button(page, 'Sign in').click();
    await expect(page).toHaveURL(/\/visits$/);
    await actions.click();
    await admin.getByRole('menuitem', { name: 'Revoke sessions' }).click();
    await expect(admin.getByRole('menu', { name: 'Actions for Synthetic New Reception' })).toBeHidden();
    await expect(account.getByText('Active', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(/\/login$/);
});

test('[DISP-03] catalog entry is admin-only and visible to dispensing', async ({ clinicianPage: page, pageAs }) => {
    expect((await page.goto('/administration/catalog'))?.status()).toBe(403);
    const admin = await pageAs('admin');
    await admin.goto('/visits');
    await link(admin, 'Dispensing catalog').click();
    await button(admin, 'New catalog item').click();
    const create = admin.getByRole('dialog', { name: 'New catalog item' });
    await expect(create).toBeVisible();
    await admin.keyboard.press('Escape');
    await expect(button(admin, 'New catalog item')).toBeFocused();
    await button(admin, 'New catalog item').click();
    await create.getByLabel('Catalog code').fill('FRAME-ADMIN');
    await create.getByLabel('Display name').fill('Synthetic Admin Frame');
    await create.getByLabel('Currency', { exact: true }).selectOption('EUR');
    await admin.getByLabel('Price', { exact: true }).fill('50.00');
    await admin.getByLabel('Units on hand').fill('3');
    await button(admin, 'Add catalog item').click();
    await expect(admin.getByRole('row', { name: /Synthetic Admin Frame.*FRAME-ADMIN/ })).toBeVisible();
    await expect(admin.getByText(/3 on hand · 0 reserved/)).toBeVisible();
    await expect(admin.getByRole('row', { name: /Synthetic Lenses.*Lens package/ })).toBeVisible();
    await button(admin, 'Search and filter catalog').click();
    await admin.getByLabel('Item type').selectOption('frame');
    await admin.getByLabel('Stock status').selectOption('available');
    await admin.getByLabel('Catalog code').fill('ADMIN');
    await button(admin, 'Apply filters').click();
    await expect(admin.getByRole('row')).toHaveCount(2);
    const visit = await prepareQuote(page.context(), 'NewCatalogFrame');
    await page.goto(`${visit}/dispensing-billing`);
    await expect(
        page.getByLabel('Frame', { exact: true }).getByRole('option', { name: /FRAME-ADMIN.*3 available/ }),
    ).toHaveCount(1);
});

test('[AUTH-04] CSV import is atomic and imported accounts require password setup', async ({
    page,
    pageAs,
    clinic,
}) => {
    const admin = await pageAs('admin');
    await admin.goto('/administration/staff');
    await button(admin, 'Import CSV').click();
    const roster = admin.getByRole('dialog', { name: 'Import staff from CSV' });
    const email = 'csv-staff@clinic.example.test';
    const row = `Synthetic CSV Staff,${email},staff`;
    const upload = async (content: string) => {
        await roster
            .getByLabel('Staff CSV file')
            .setInputFiles({ name: 'staff.csv', mimeType: 'text/csv', buffer: Buffer.from(content) });
        await button(admin, 'Import staff').click();
    };
    await upload(`name,email,role\n${row}\nDuplicate Existing,staff@clinic.example.test,staff\n`);
    await expect(roster.getByRole('alert')).toContainText('Line 3');
    await expect(admin.getByText(email, { exact: true })).toHaveCount(0);
    await upload(`name,email,role\n${row}\nSynthetic CSV Clinician,csv-clinician@clinic.example.test,clinician\n`);
    await expect(admin.getByText(/Imported 2 staff account/)).toBeVisible();
    const links = admin.getByRole('dialog', { name: 'Staff setup links' });
    await button(admin, 'Generate setup links').click();
    await expect(links.getByLabel('Setup link for Synthetic CSV Clinician')).toBeVisible();
    const setupLink = await links.getByLabel('Setup link for Synthetic CSV Staff').inputValue();
    await button(admin, 'Close').click();
    const account = admin.getByRole('row').filter({ hasText: email });
    await expect(account.getByText(/Awaiting password setup/)).toBeVisible();
    await page.goto('/login');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(clinic.password);
    await button(page, 'Sign in').click();
    await expect(page.getByLabel('Email address')).toHaveAttribute('aria-invalid', 'true');

    await page.goto(setupLink);
    await expect(page).toHaveURL(`${clinic.origin}/staff/setup`);
    await page.getByLabel('Password', { exact: true }).fill(clinic.password);
    await page.getByLabel('Confirm password').fill('synthetic-different-password');
    await button(page, 'Activate my account').click();
    await expect(page.getByText('The passwords do not match.')).toBeVisible();
    await page.getByLabel('Confirm password').fill(clinic.password);
    await button(page, 'Activate my account').click();
    await expect(page).toHaveURL(/\/visits$/);
    expect((await page.goto('/administration/staff'))?.status()).toBe(403);
});
