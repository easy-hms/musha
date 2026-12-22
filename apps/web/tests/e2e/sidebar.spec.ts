import { accessibility, expect, test } from './clinic';

test('[UI-04] clinic navigation stays operable in the icon rail and mobile drawer', async ({ pageAs }) => {
    const page = await pageAs('staff');
    await page.goto('/patients');
    const navigation = page.getByRole('navigation', { name: 'Clinic' });
    const patients = navigation.getByRole('link', { name: 'Patients', exact: true });
    await expect(patients).toHaveAttribute('aria-current', 'page');
    await expect(patients).toHaveCSS('font-size', '14px');
    await expect(navigation.getByText('Patient care')).toHaveCSS('font-size', '12px');
    await expect(page.getByRole('button', { name: /account options/ }).getByText('Clinic staff')).toHaveCSS(
        'font-size',
        '12px',
    );
    await expect(navigation.getByRole('link', { name: 'Staff accounts' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect(patients.getByText('Patients')).toBeHidden();
    await page.getByRole('link', { name: 'Clinic home' }).focus();
    await page.keyboard.press('Tab');
    await expect(navigation.getByRole('link', { name: 'Overview', exact: true })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(patients).toBeFocused();
    await expect(page.locator('.sidebar-tooltip').getByText('Patients', { exact: true })).toBeVisible();
    await patients.press('Enter');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    const open = page.getByRole('button', { name: 'Open navigation' });
    const drawer = page.getByRole('dialog', { name: 'Clinic navigation' });
    await expect(navigation).toBeHidden();
    await open.press('Enter');
    await expect(drawer.getByRole('button', { name: 'Close navigation' })).toBeFocused();
    await accessibility(page);
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(open).toBeFocused();
    await open.click();
    await drawer.getByRole('link', { name: 'Appointments', exact: true }).click();
    await expect(page).toHaveURL(/\/appointments$/);
    await expect(drawer).toBeHidden();
    await open.click();
    await expect(drawer.getByRole('link', { name: 'Appointments', exact: true })).toHaveAttribute(
        'aria-current',
        'page',
    );
});
