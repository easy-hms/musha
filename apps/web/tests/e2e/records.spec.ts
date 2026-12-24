import { accessibility, expect, test } from './clinic';
import { prepareQuote, prepareVisit } from './clinic-api';
import { book, button, issuePrescription, link, makeQuote, pay, register } from './workflows';

test('[EXAM-02, RX-02, DOC-01] signed addenda, outgoing referral and prescription history', async ({
    clinicianPage: page,
}) => {
    const visit = await prepareVisit(page.context(), 'Clinical');
    await page.goto(visit);
    await page.getByText('Exam amendments', { exact: true }).click();
    const amendment = page.getByRole('form', { name: 'Exam amendments' });
    await amendment.getByLabel('Exam section').selectOption('plan');
    await amendment.getByLabel('Corrected information').fill('Synthetic addendum');
    await amendment.getByLabel('Reason for amendment').fill('Clarify the original examination');
    await amendment.getByRole('button', { name: 'Sign amendment' }).click();
    await expect(page.getByText('Synthetic addendum', { exact: true })).toBeVisible();
    await expect(button(page, 'Review exam')).toHaveCount(0);
    await page.getByText('Outgoing referrals', { exact: true }).click();
    const referral = page.getByRole('form', { name: 'Outgoing referrals' });
    await referral.getByLabel('Recipient').fill('Synthetic Referral Practice');
    await referral.getByLabel('Clinical reason').fill('Synthetic routine review');
    await referral.getByRole('button', { name: 'Issue referral' }).click();
    const download = page.waitForEvent('download');
    await link(page, 'Download referral letter').click();
    expect((await download).suggestedFilename()).toMatch(/^referral-\d+\.txt$/);
    await link(page, 'Open print-ready referral').click();
    await expect(page.getByRole('heading', { name: 'Clinical referral' })).toBeVisible();
    await expect(page.getByText('Synthetic Referral Practice', { exact: true })).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    await expect(button(page, 'Print or save as PDF')).toBeHidden();
    expect((await page.pdf({ format: 'A4' })).subarray(0, 4).toString()).toBe('%PDF');
    await page.emulateMedia({ media: 'screen' });
    await issuePrescription(page, visit);
    const originalPrint = await link(page, 'Open print-ready prescription').getAttribute('href');
    await button(page, 'Replace prescription').click();
    const replacement = page.getByRole('region', { name: 'Replacement draft' });
    await replacement.getByRole('group', { name: 'Right eye (OD)' }).getByLabel('Sphere (D)').fill('-0.50');
    await replacement.getByLabel('Reason for replacement').fill('Synthetic measurement correction');
    await replacement.getByRole('button', { name: 'Review prescription' }).click();
    await replacement.getByRole('button', { name: 'Issue replacement' }).click();
    await expect(page.getByRole('heading', { name: 'Prescription history' })).toBeVisible();
    await page.getByText('Reissue unchanged copy', { exact: true }).click();
    await page.getByLabel('Reason for reissue').fill('Synthetic copy request');
    await button(page, 'Issue unchanged copy').click();
    await expect(page.getByText(/Reissued unchanged from/).first()).toBeVisible();
    if (!originalPrint) throw new Error('Expected a printable link for the original issue');
    await page.goto(originalPrint);
    await expect(page.getByText(/Superseded — for reference only/)).toBeVisible();
    await expect(page.getByRole('cell', { name: '-0.25', exact: true })).toBeVisible();
    await accessibility(page);
    await page.emulateMedia({ media: 'print' });
    await expect(button(page, 'Print or save as PDF')).toBeHidden();
    expect((await page.pdf({ format: 'A4' })).subarray(0, 4).toString()).toBe('%PDF');
});

test('[REC-01] archive, restore and merge retain the patient record history', async ({ clinicianPage: page }) => {
    await register(page, 'Retained');
    await expect(page).toHaveTitle(/Patient #\d+/);
    const retainedNumber = (await page.title()).match(/Patient #(\d+)/)?.[1] ?? '';
    const duplicate = await register(page, 'Duplicate');
    await page.goto(`${duplicate}/maintenance`);
    await page.getByLabel('Reason (required)', { exact: true }).fill('Synthetic archive');
    page.once('dialog', (dialog) => void dialog.accept());
    await button(page, 'Archive record').click();
    await expect(button(page, 'Restore record')).toBeVisible();
    await page.getByLabel('Reason (required)', { exact: true }).fill('Synthetic restoration');
    await button(page, 'Restore record').click();
    await expect(button(page, 'Archive record')).toBeVisible();
    await page.getByLabel('Retained patient number').fill(retainedNumber);
    await button(page, 'Review merge').click();
    await page
        .getByLabel('Why these records are duplicates')
        .fill('Synthetic duplicate verified against the retained patient');
    page.once('dialog', (dialog) => void dialog.accept());
    await button(page, 'Merge duplicate').click();
    await expect(page.getByText(/merged/i).first()).toBeVisible();
    await page.goto(`${duplicate}/maintenance`);
    await expect(button(page, 'Restore record')).toHaveCount(0);
    await expect(page.getByText('Synthetic archive', { exact: true })).toBeVisible();
    await expect(page.getByText('Synthetic restoration', { exact: true })).toBeVisible();
});

test('[SCHED-03] a future booking can be rescheduled without rewriting the original', async ({
    clinicianPage: page,
}) => {
    const patient = await register(page, 'Reschedule');
    const booked = await book(page, patient, 2);
    await page.goto(`${patient}/appointments`);
    const actions = page.getByRole('button', { name: /^Actions for appointment at / });
    const reschedule = page.getByRole('menuitem', { name: 'Reschedule' });
    await actions.press('ArrowDown');
    await expect(reschedule).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Cancel booking' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(actions).toBeFocused();
    await expect(reschedule).toBeHidden();
    await actions.press('ArrowDown');
    await expect(reschedule).toBeFocused();
    await page.keyboard.press('Enter');
    await page.getByLabel('Date and time').fill(`${booked}T16:00`);
    await button(page, 'Reschedule appointment').click();
    await page.goto(`${patient}/appointments`);
    await expect(page.getByRole('cell', { name: 'Rescheduled', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Scheduled', exact: true })).toBeVisible();
});

test('[DISP-02] cancelling a confirmed order releases the frame and credits the invoice', async ({
    clinicianPage: page,
}) => {
    const visit = await prepareQuote(page.context(), 'Cancellation');
    await page.goto(`${visit}/dispensing-billing`);
    await makeQuote(page);
    await page.getByLabel('Cancellation reason (required)').fill('Synthetic cancellation before lab');
    page.once('dialog', (dialog) => void dialog.accept());
    await button(page, 'Cancel dispensing order').click();
    await expect(page.getByRole('heading', { name: /^Cancelled order #/ })).toBeVisible();
    await expect(page.getByText('Dispensing cancellation credit', { exact: true }).first()).toBeVisible();
    const anotherVisit = await prepareQuote(page.context(), 'FrameReuse');
    await page.goto(`${anotherVisit}/dispensing-billing`);
    await expect(page.getByLabel('Frame', { exact: true }).locator('option').nth(1)).toHaveText(/1 available/);
    await page.goto(`${visit}/dispensing-billing`);
    await expect(page.getByRole('heading', { name: /^Build replacement quote for order #/ })).toBeVisible();
    await makeQuote(page);
    await expect(page.getByText(/^Replaces dispensing order #/)).toBeVisible();
});

test('[SCHED-05] a clinical recall is only a recommendation until explicitly booked', async ({
    clinicianPage: page,
    clinic,
}) => {
    const date = new Date(clinic.clock.instant);
    date.setUTCDate(date.getUTCDate() + 14);
    const recallDay = date.toISOString().slice(0, 10);
    const visit = await prepareVisit(page.context(), 'Recall', { recallDate: recallDay });
    await page.goto(visit);
    const patient = await page.getByRole('link', { name: /^Patient #\d+$/ }).getAttribute('href');
    if (!patient) throw new Error('Expected the visit to link to its patient');
    await page.goto(`${patient}/appointments`);
    await link(page, 'Book recall').click();
    await expect(page.getByText(/Recommended recall date:/)).toContainText(recallDay);
    await page.getByLabel('Date and time').fill(`${recallDay}T11:00`);
    await button(page, 'Book recall appointment').click();
    await expect(page.getByRole('cell', { name: 'Scheduled', exact: true })).toHaveCount(1);
    await expect(link(page, 'Book recall')).toHaveCount(0);
});

test('[LAB-03, LAB-04] cancel, refund and replace on the same visit without losing history', async ({
    clinicianPage: page,
    pageAs,
}) => {
    const visit = await prepareQuote(page.context(), 'LabCancellation');
    await page.goto(`${visit}/dispensing-billing`);
    await makeQuote(page);
    await pay(page, '180');
    await expect(page.getByText('Paid in full', { exact: true })).toBeVisible();
    await link(page, 'Lab submission').click();
    await button(page, 'Submit to lab queue').click();
    const oldLabHeading = await page.getByRole('heading', { name: /^Lab order #/ }).innerText();
    await expect(page.getByRole('option', { name: /Confirm lab cancellation/ })).toHaveCount(0);

    const admin = await pageAs('admin');
    await admin.goto(`${visit}/lab`);
    await admin.getByLabel('Lab action').selectOption('send');
    await button(admin, 'Save lab progress').click();
    await expect(admin.locator('header').getByText('Sent to lab', { exact: true })).toBeVisible();
    await admin.getByLabel('Lab action').selectOption('cancel_lab');
    await admin.getByLabel('Lab note').fill('Lab confirmed stop; frame physically returned');
    await button(admin, 'Save lab progress').click();
    await expect(admin.getByText('Lab cancelled', { exact: true })).toBeVisible();
    await expect(link(admin, 'Open printable work order')).toHaveCount(0);

    await admin.goto(`${visit}/dispensing-billing`);
    await admin.getByLabel('Cancellation reason (required)').fill('Synthetic cancellation after lab');
    admin.once('dialog', (dialog) => void dialog.accept());
    await button(admin, 'Cancel dispensing order').click();
    await expect(admin.getByText(/Refund enough cash/)).toBeVisible();
    await admin.getByLabel('Change type').selectOption('refund');
    await admin.getByLabel('Amount (EUR)', { exact: true }).fill('100');
    await admin.getByLabel('Reason (required)', { exact: true }).fill('Synthetic cash returned after lab cancellation');
    await button(admin, 'Record refund').click();
    await expect(admin.getByText('Synthetic cash returned after lab cancellation', { exact: true })).toBeVisible();

    await admin.getByLabel('Cancellation reason (required)').fill('Synthetic cancellation after lab');
    admin.once('dialog', (dialog) => void dialog.accept());
    await button(admin, 'Cancel dispensing order').click();
    await expect(admin.getByRole('heading', { name: /^Cancelled order #/ })).toBeVisible();
    await expect(admin.getByText('Dispensing cancellation credit', { exact: true }).first()).toBeVisible();
    await expect(admin.getByLabel('Frame', { exact: true }).locator('option').nth(1)).toHaveText(/1 available/);

    await admin.getByLabel('Change type').selectOption('refund');
    await admin.getByLabel('Amount (EUR)', { exact: true }).fill('80');
    await admin.getByLabel('Reason (required)', { exact: true }).fill('Return consultation cash before void');
    await button(admin, 'Record refund').click();
    await expect(admin.getByText('Return consultation cash before void', { exact: true })).toBeVisible();
    await admin.getByLabel('Change type').selectOption('void');
    await admin.getByLabel('Reason (required)', { exact: true }).fill('Replace original invoice');
    admin.once('dialog', (dialog) => void dialog.accept());
    await button(admin, 'Void invoice').click();
    await expect(admin.getByRole('heading', { name: /^Replace voided invoice #/ })).toBeVisible();
    await admin.getByLabel('Currency', { exact: true }).selectOption('EUR');
    await admin.getByLabel('Consultation fee').fill('80');
    await button(admin, 'Create replacement invoice').click();
    await expect(admin.getByText(/^Replaces invoice #/)).toBeVisible();
    await makeQuote(admin);
    await pay(admin, '180');
    await expect(admin.getByText('Paid in full', { exact: true })).toBeVisible();
    await link(admin, 'Lab submission').click();
    await button(admin, 'Submit to lab queue').click();
    const newLabHeading = admin.getByRole('heading', { name: /^Lab order #/ });
    await expect(newLabHeading).toBeVisible();
    await expect(newLabHeading).not.toHaveText(oldLabHeading);
    await expect(admin.getByText('Awaiting manual send', { exact: true })).toBeVisible();
    await page.getByLabel('Lab action').selectOption('send');
    await button(page, 'Save lab progress').click();
    await expect(page.getByText(/This lab action is no longer available/)).toBeVisible();
    await admin.reload();
    await expect(admin.getByText('Awaiting manual send', { exact: true })).toBeVisible();
    await admin.goto('/lab');
    await link(admin, oldLabHeading).click();
    await expect(admin.getByRole('heading', { name: oldLabHeading })).toBeVisible();
    await expect(admin.getByText('Lab cancelled', { exact: true })).toBeVisible();
    await expect(button(admin, 'Save lab progress')).toHaveCount(0);
    await admin.goto(`${visit}/dispensing-billing?section=invoice`);
    await admin.getByText(/^Voided invoices/).click();
    await admin.getByRole('link', { name: /^View voided invoice #/ }).click();
    await expect(admin.getByText('Replace original invoice', { exact: true })).toBeVisible();
    await expect(admin.getByRole('heading', { name: 'Record payment' })).toHaveCount(0);
});
