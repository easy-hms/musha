import { expect, test } from './clinic';

test('[UI-05] clinic directories share a type scale, control sizes and a local font', async ({ pageAs }) => {
    const page = await pageAs('staff');
    await page.setViewportSize({ width: 1440, height: 900 });

    for (const [path, title, table] of [
        ['/patients', 'Patients', 'Patient directory'],
        ['/visits', 'Visits', 'Visit queue'],
        ['/lab', 'Lab queue', 'Submitted lab orders'],
    ]) {
        await page.goto(path);
        await expect(page.getByRole('heading', { name: title, level: 1 })).toHaveCSS('font-size', '30px');
        await expect(page.getByRole('heading', { name: table, level: 2 })).toHaveCSS('font-size', '18px');
        const list = page.getByRole('table', { name: table });
        await expect(list).toHaveCSS('font-size', '14px');
        await expect(list.getByRole('columnheader').first()).toHaveCSS('padding-inline-start', '16px');
    }

    const localFont = await page.evaluate(async () => {
        const faces = await document.fonts.load('14px "Instrument Sans Variable"', 'Clinic');
        const resources = performance.getEntriesByType('resource');
        return (
            faces.some(({ status }) => status === 'loaded') &&
            resources.some(({ name }) => {
                const url = new URL(name);
                return url.origin === location.origin && /\/instrument-sans-.*\.woff2$/.test(url.pathname);
            })
        );
    });
    expect(localFont).toBe(true);

    await page.goto('/patients');
    await page.getByRole('button', { name: 'Search and filter patients' }).click();
    const search = page.getByRole('search');
    const input = search.getByLabel('Patient name', { exact: true });
    const select = search.getByLabel('Visit status', { exact: true });
    const apply = search.getByRole('button', { name: 'Apply filters' });
    for (const control of [input, select, apply]) {
        await expect(control).toHaveCSS('min-height', '44px');
        await expect(control).toHaveCSS('font-size', '14px');
    }

    await page.setViewportSize({ width: 320, height: 740 });
    await expect(input).toHaveCSS('font-size', '16px');
    await expect(select).toHaveCSS('font-size', '16px');
    await page.evaluate(() => document.documentElement.style.setProperty('font-size', '125%'));
    await expect(input).toHaveCSS('font-size', '20px');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
