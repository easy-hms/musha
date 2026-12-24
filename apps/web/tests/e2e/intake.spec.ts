import { readFile } from 'node:fs/promises';
import { expect, test } from './clinic';
import { button, link } from './workflows';

test('[CARE-03] coverage and incoming referral intake with private attachment access', async ({
    clinicianPage: page,
    pageAs,
}) => {
    await page.goto('/patients/new');
    const identity = page.getByRole('tab', { name: 'Identity & contact' });
    const insurance = page.getByRole('tab', { name: /^Insurance/ });
    const referral = page.getByRole('tab', { name: /^Referrals/ });
    const firstName = page.getByLabel('First name', { exact: true });
    await identity.press('ArrowRight');
    await expect(insurance).toBeFocused();
    await expect(insurance).toHaveAttribute('aria-selected', 'true');
    const insurancePanel = page.getByRole('tabpanel', { name: /^Insurance/ });
    await expect(insurancePanel).toBeVisible();
    await expect(insurance).toHaveAttribute('aria-controls', (await insurancePanel.getAttribute('id')) ?? '');
    await page.getByLabel('Insurance provider').fill('Discard this draft');
    await button(page, 'Skip insurance for now').click();
    await expect(identity).toBeFocused();
    await identity.press('ArrowRight');
    await expect(page.getByLabel('Insurance provider')).toHaveValue('');
    await page.getByLabel('Insurance provider').fill('Synthetic insurer');
    await page.getByLabel('Member ID').fill('SYN-100');
    await page.getByLabel('Policyholder relationship').selectOption('self');
    await insurance.press('End');
    await expect(referral).toBeFocused();
    await page.getByLabel('Referral source').selectOption('clinician');
    await page.getByLabel('Referring clinician or practice').fill('Synthetic practice');
    await page.getByLabel('Reason for referral (optional)').fill('Synthetic confidential reason');
    await button(page, 'Register patient').click();
    await expect(identity).toHaveAttribute('aria-selected', 'true');
    await expect(firstName).toBeFocused();
    await firstName.fill('Synthetic');
    await page.getByLabel('Last name', { exact: true }).fill('Referral');
    await page.getByLabel('Date of birth', { exact: true }).fill('1989-03-12');
    await identity.press('ArrowRight');
    await expect(page.getByLabel('Insurance provider')).toHaveValue('Synthetic insurer');
    await insurance.press('End');
    await expect(page.getByLabel('Referring clinician or practice')).toHaveValue('Synthetic practice');
    await button(page, 'Register patient').click();
    await expect(page).toHaveURL(/\/patients\/[0-9a-f-]{36}$/);
    const patient = new URL(page.url()).pathname;
    await expect(page.getByText('Synthetic insurer', { exact: true })).toBeVisible();
    await expect(page.getByText('Synthetic confidential reason', { exact: true })).toBeVisible();
    await page.getByText('Attach private document', { exact: true }).click();
    const file = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/n0sAAAAASUVORK5CYII=',
        'base64',
    );
    await page.getByLabel(/Referral document/).setInputFiles({
        name: 'synthetic-referral.png',
        mimeType: 'image/png',
        buffer: file,
    });
    await button(page, 'Attach document').click();
    const document = link(page, 'synthetic-referral.png');
    await expect(document).toBeVisible();
    const attachment = await document.getAttribute('href');
    if (!attachment) throw new Error('Expected a private attachment URL');
    const downloading = page.waitForEvent('download');
    await document.click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/^referral-document-[0-9a-f-]{36}\.png$/);
    expect(await readFile(await download.path())).toEqual(file);

    await link(page, 'Correct insurance').click();
    await page.getByLabel('Member ID').fill('SYN-101');
    await page.getByLabel('Reason for correction').fill('Synthetic membership correction');
    await button(page, 'Save correction').click();
    await expect(page.getByText(/Synthetic membership correction/)).toBeVisible();
    await link(page, 'Correct referral').click();
    await page.getByLabel('Referring clinician or practice').fill('Synthetic updated practice');
    await page.getByLabel('Reason for correction').fill('Synthetic referral correction');
    await button(page, 'Save correction').click();
    await expect(page.getByText(/Synthetic referral correction/)).toBeVisible();
    await expect(link(page, 'synthetic-referral.png')).toBeVisible();

    await test.step('Confirm reception cannot access clinical details or the attachment', async () => {
        const receptionPage = await pageAs('staff');
        await receptionPage.goto(patient);
        await expect(receptionPage.getByText('Synthetic insurer', { exact: true }).first()).toBeVisible();
        await expect(receptionPage.getByText('Synthetic confidential reason', { exact: true })).toHaveCount(0);
        expect((await receptionPage.request.get(attachment)).status()).toBe(403);
    });
});
