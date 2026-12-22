import { expect, test } from './clinic';
import { button, register } from './workflows';

test.use({
    clinicClock: { instant: '2030-03-10T06:59:00Z', timezone: 'America/New_York' },
    timezoneId: 'America/New_York',
});

test('[SCHED-06] a clinic does not book a wall time skipped by daylight saving', async ({ clinicianPage: page }) => {
    const patient = await register(page, 'SpringForward');
    await page.goto(`${patient}/appointments/new`);
    const time = page.getByLabel('Date and time', { exact: true });
    await expect(time).toHaveAttribute('min', '2030-03-10T01:59');
    await time.fill('2030-03-10T02:30');
    await button(page, 'Schedule appointment').click();
    await expect(page.getByText('Enter a valid appointment date and time that is not in the past.')).toBeVisible();
    await time.fill('2030-03-10T03:00');
    await button(page, 'Schedule appointment').click();
    await expect(page).toHaveURL(new RegExp(`${patient}$`));
    await page.goto('/appointments');
    await expect(page.getByRole('cell', { name: '03:00', exact: true })).toBeVisible();
});
