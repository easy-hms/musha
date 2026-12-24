import { accessibility, expect, signIn, test } from './clinic';
import { overdueBookingDay } from './clinic-host';
import {
    applyQueueFilters,
    book,
    button,
    createInvoice,
    finalizeExam,
    issuePrescription,
    link,
    makeQuote,
    pay,
    register,
} from './workflows';

test(
    '[CARE-01, SCHED-01, EXAM-01, RX-01, BILL-01, DISP-01, LAB-01, UI-02] booked patient through collected eyewear',
    { tag: '@smoke' },
    async ({ clinicianPage: page }) => {
        const { patient, day } = await test.step('Register a patient and book an appointment', async () => {
            const patient = await register(page, 'Collection');
            return { patient, day: await book(page, patient) };
        });
        await page.goto(`/appointments?day=${day}&size=50`);
        await expect(page.getByLabel('Rows per page')).toHaveValue('5');
        await expect(page.getByLabel('Rows per page').locator('option')).toHaveText(['5', '8']);
        await page.getByRole('link', { name: /Synthetic Collection/ }).click();
        await page.getByRole('button', { name: /^Actions for appointment at / }).click();
        await page.getByRole('menuitem', { name: 'Check in' }).click();
        await expect(page).toHaveURL(/\/visits\/[0-9a-f-]{36}$/);
        const visit = new URL(page.url()).pathname;
        await expect(page).toHaveTitle(/Visit #\d+/);
        const visitNumber = (await page.title()).match(/Visit #(\d+)/)?.[1] ?? '';
        await test.step('Finalize the exam and issue a prescription', async () => {
            await finalizeExam(page);
            await issuePrescription(page, visit);
        });
        await test.step('Create the invoice and confirm the dispensing quote', async () => {
            await createInvoice(page, visit);
            await makeQuote(page);
        });
        await link(page, 'Lab submission').click();
        await expect(page.getByText(/Pay the visit invoice in full before submitting/)).toBeVisible();
        await expect(button(page, 'Submit to lab queue')).toHaveCount(0);
        await page.goto(`${visit}/invoice`);
        await expect(page.locator('#visit-invoice')).toBeFocused();
        await pay(page, '200');
        await expect(page.getByText(/Payment exceeds this invoice/)).toBeVisible();
        await pay(page, '80');
        await expect(page.getByText('Cash payment recorded.', { exact: true })).toBeVisible();
        await pay(page, '100');
        await expect(page.getByText('Paid in full', { exact: true })).toBeVisible();
        await link(page, 'Lab submission').click();
        await button(page, 'Submit to lab queue').click();
        await expect(page.getByRole('heading', { name: /^Lab order #/ })).toBeVisible();
        await expect(page.getByText('32.25', { exact: true })).toBeVisible();
        await expect(page.getByText('Synthetic anti-reflective', { exact: true })).toBeVisible();
        await link(page, 'Open printable work order').click();
        await expect(page.getByRole('heading', { name: /^Lab work order #/ })).toBeVisible();
        await expect(page.getByText('32.25', { exact: true })).toBeVisible();
        await expect(page.getByText('Synthetic Collection', { exact: true })).toHaveCount(0);
        await page.emulateMedia({ media: 'print' });
        await expect(button(page, 'Print or save as PDF')).toBeHidden();
        await page.emulateMedia({ media: 'screen' });
        await link(page, 'Back to lab order').click();
        await expect(button(page, 'Record handover')).toHaveCount(0);
        for (const [action, status] of [
            ['send', 'Sent to lab'],
            ['receive', 'Awaiting quality check'],
            ['pass_qc', 'Ready for pickup or dispatch'],
        ]) {
            await page.getByLabel('Lab action').selectOption(action);
            await button(page, 'Save lab progress').click();
            await expect(page.locator('header').getByText(status, { exact: true })).toBeVisible();
        }
        await page.getByLabel('Handover method').selectOption('collected');
        await button(page, 'Record handover').click();
        await expect(page.getByText('Patient handover recorded.', { exact: true })).toBeVisible();
        await page.reload();
        await expect(page.getByText(/Collected on/)).toBeVisible();
        await expect(button(page, 'Record handover')).toHaveCount(0);
        await page.goto(`${visit}/dispensing-billing`);
        await expect(page.getByText('The frame was deducted from stock at handover.')).toBeVisible();
        await page.goto('/lab');
        await expect(page.getByRole('cell', { name: 'Handed over', exact: true })).toBeVisible();
        await button(page, 'Search and filter lab orders').click();
        await page.getByLabel('Frame', { exact: true }).fill('Synthetic Frame');
        await page.getByLabel('Visit number', { exact: true }).fill(visitNumber);
        await applyQueueFilters(page, '/lab/query');
        await expect(page.getByRole('cell', { name: 'Handed over', exact: true })).toBeVisible();
        await page.getByLabel('Frame', { exact: true }).fill('Nonmatching frame');
        await applyQueueFilters(page, '/lab/query');
        await expect(page.getByText('No lab orders match these filters.', { exact: true })).toBeVisible();
        expect(new URL(page.url()).search).toBe('');
        await page.goto('/visits');
        await button(page, 'Search and filter visits').click();
        await page.getByLabel('Patient name', { exact: true }).fill('Synthetic Collection');
        await page.getByLabel('Visit status', { exact: true }).selectOption('complete');
        await applyQueueFilters(page, '/visits/query');
        await expect(page.getByRole('cell', { name: 'Handed over', exact: true })).toBeVisible();
        await page.getByLabel('Visit status', { exact: true }).selectOption('handover');
        await applyQueueFilters(page, '/visits/query');
        await expect(page.getByText('No visits match these filters.', { exact: true })).toBeVisible();
        expect(new URL(page.url()).search).toBe('');
        await page.goto(`${patient}/appointments?status=checked_in`);
        await expect(page.getByRole('link', { name: /^Visit #/ })).toHaveAttribute('href', visit);
    },
);

test(
    '[AUTH-01, BILL-02] staff can bill but only admins can correct and refund',
    { tag: '@smoke' },
    async ({ page, pageAs, clinic }) => {
        await signIn(page, clinic, 'staff');
        await page.goto('/patients/new');
        await page.getByLabel('First name', { exact: true }).fill('Synthetic');
        await page.getByLabel('Last name', { exact: true }).fill('Permissions');
        await page.getByLabel('Date of birth', { exact: true }).fill('1989-03-12');
        await button(page, 'Register and check in').click();
        await expect(page.getByText('Patient registered and checked in.', { exact: true })).toBeVisible();
        await page.getByRole('button', { name: /Actions for visit.*Synthetic Permissions/ }).click();
        await page.getByRole('menuitem', { name: 'Dispensing & billing' }).click();
        await expect(page).toHaveURL(/\/visits\/[0-9a-f-]{36}\/dispensing-billing$/);
        const visit = new URL(page.url()).pathname.replace('/dispensing-billing', '');
        expect((await page.goto(`${visit}/prescription`))?.status()).toBe(403);
        expect((await page.goto(visit))?.status()).toBe(403);
        await createInvoice(page, visit);
        await pay(page, '40');
        await expect(page.getByText('Cash payment recorded.', { exact: true })).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Correct invoice or record refund' })).toHaveCount(0);

        await test.step('Correct and refund the invoice as an admin', async () => {
            const work = await pageAs('admin');
            await work.goto(`${visit}/dispensing-billing`);
            await work.getByLabel('Change type').selectOption('debit');
            await work.getByLabel('Amount (EUR)', { exact: true }).fill('5');
            await work.getByLabel('Reason (required)').fill('Synthetic additional charge');
            await button(work, 'Save correction').click();
            await expect(work.getByRole('heading', { name: 'Invoice changes' })).toBeVisible();
            await work.getByLabel('Change type').selectOption('refund');
            await work.getByLabel('Amount (EUR)', { exact: true }).fill('10');
            await work.getByLabel('Reason (required)').fill('Synthetic cash refund');
            await button(work, 'Record refund').click();
            await expect(work.getByText('Synthetic cash refund', { exact: true })).toBeVisible();
            await expect(work.getByText('Synthetic additional charge', { exact: true })).toBeVisible();
        });
        const account = page.getByRole('button', { name: /account options/ });
        const signOut = page.getByRole('menuitem', { name: 'Sign out' });
        await expect(signOut).toBeHidden();
        await account.focus();
        await page.keyboard.press('Enter');
        const menu = page.getByRole('menu', { name: 'Staff account' });
        await expect(menu).toBeVisible();
        const [triggerBounds, menuBounds] = await Promise.all([account.boundingBox(), menu.boundingBox()]);
        expect(menuBounds?.x ?? 0).toBeGreaterThan((triggerBounds?.x ?? 0) + (triggerBounds?.width ?? 0));
        await expect(signOut).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(account).toBeFocused();
        await expect(signOut).toBeHidden();
        await page.setViewportSize({ width: 390, height: 844 });
        await button(page, 'Open navigation').click();
        await account.click();
        await expect(menu).toBeVisible();
        const mobile = await menu.boundingBox();
        expect(mobile?.x ?? -1).toBeGreaterThanOrEqual(0);
        expect((mobile?.x ?? 0) + (mobile?.width ?? 390)).toBeLessThanOrEqual(390);
        await accessibility(page);
        await page.keyboard.press('Escape');
        await expect(menu).toBeHidden();
        await expect(page.getByRole('dialog', { name: 'Clinic navigation' })).toBeVisible();
        await expect(account).toBeFocused();
        await account.click();
        await signOut.click();
        await expect(page).toHaveURL(/\/login$/);
        await page.goto(`${visit}/dispensing-billing`);
        await expect(page).toHaveURL(/\/login$/);
    },
);

test('[SCHED-02, UI-01] month calendar keyboard navigation, no-show, and responsive accessibility', async ({
    pageAs,
}) => {
    const page = await pageAs('staff');
    await page.goto('/appointments');
    const calendar = page.getByRole('grid');
    const selected = calendar.locator('[aria-selected=true] a');
    await selected.focus();
    const today = await selected.getAttribute('data-calendar-day');
    await page.keyboard.press(today?.endsWith('-01') ? 'ArrowRight' : 'ArrowLeft');
    const focused = await calendar.locator('a:focus').getAttribute('data-calendar-day');
    expect(focused).not.toBe(today);
    await page.keyboard.press('Enter');
    await expect(selected).toHaveAttribute('data-calendar-day', focused ?? '');
    await expect(selected).toBeFocused();
    await page.goto('/appointments');
    await expect(page.getByText('No bookings for this day', { exact: true })).toBeVisible();
    await page.getByLabel('Jump to date').fill(overdueBookingDay);
    await button(page, 'Go').click();
    await page.getByRole('link', { name: /Synthetic Booking/ }).click();
    await page.getByRole('button', { name: /^Actions for appointment at / }).click();
    const noShow = page.getByRole('menuitem', { name: /record no.show/i });
    page.once('dialog', (dialog) => void dialog.dismiss());
    await noShow.click();
    await expect(noShow).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Scheduled', exact: true })).toBeVisible();
    page.once('dialog', (dialog) => void dialog.accept());
    await noShow.click();
    await expect(page.getByRole('cell', { name: 'No-show', exact: true })).toBeVisible();
    await page.goto('/appointments');
    await page.setViewportSize({ width: 390, height: 844 });
    await accessibility(page);
});
