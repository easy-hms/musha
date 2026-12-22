import { expect, signIn, test } from './clinic';
import { prepareQuote } from './clinic-api';
import { button, link } from './workflows';

test('[UI-03] WebKit renders the account, calendar, dispensing, invoice and print surfaces', async ({
    page,
    clinic,
}) => {
    await signIn(page, clinic, 'clinician', '/appointments');
    const calendar = page.getByRole('grid');
    await expect(calendar).toBeVisible();
    const selected = calendar.locator('[aria-selected=true] a');
    await selected.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/day=2030-04-16/);
    const account = page.getByRole('button', { name: /account options/ });
    await account.click();
    const signOut = page.getByRole('menuitem', { name: 'Sign out' });
    await expect(signOut).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(signOut).toBeHidden();

    const visit = await prepareQuote(page.context(), 'WebKit');
    await page.goto(`${visit}/invoice`);
    await expect(page.getByRole('region', { name: 'Invoice & payments' })).toBeFocused();
    await expect(page.getByRole('region', { name: 'Order & stock' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /^Invoice #/ })).toBeVisible();
    await page.goto(`${visit}/prescription`);
    await link(page, 'Open print-ready prescription').click();
    await expect(page.getByRole('heading', { name: 'Spectacle prescription', exact: true })).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    await expect(button(page, 'Print or save as PDF')).toBeHidden();
    await expect(page.getByRole('cell', { name: '-0.25', exact: true })).toBeVisible();
});
