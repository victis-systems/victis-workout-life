// Every screen opens without an error, with no data and with sample data.
const { test, expect } = require('./fixtures');
const { UI_FIXES, STREAK_LABEL, SETTINGS_SECTIONS, SAMPLE, start, tap, openSettings, openDataSheet } = require('./app');

const DATASETS = { empty: {}, 'sample data': SAMPLE };

test('the app under test is Workout Life', async ({ page }) => {
  await start(page);
  expect(await page.evaluate(() => window.VICTIS_LIFE_TAB)).toBe(2);
  expect(await page.title()).toMatch(/Workout Life/);
});

for (const [label, data] of Object.entries(DATASETS)) {
  test.describe(`screens (${label})`, () => {
    test('workout screen: notes, circuit timer, movement log and history', async ({ page, errors }) => {
      await start(page, data);
      await expect(page.getByText('📝 Session Notes')).toBeVisible();
      await expect(page.getByText('⏱ Circuit Timer')).toBeVisible();
      // After the UI review fixes the streak card stays hidden until the first log.
      if (UI_FIXES && !data.ft_workouts) await expect(page.getByText(STREAK_LABEL)).toHaveCount(0);
      else await expect(page.getByText(STREAK_LABEL)).toBeVisible();
      await expect(page.getByText("Log today's movement")).toBeVisible();
      await tap(page, /recent history/);
      await expect(page.getByRole('button', { name: /Hide recent history/ })).toBeVisible();
      if (data.ft_workouts) await expect(page.getByText('Lift').first()).toBeVisible();
      await tap(page, /recent history/);
      await expect(page.getByRole('button', { name: /Show recent history/ })).toBeVisible();
      expect(errors).toEqual([]);
    });

    test('circuit timer starts', async ({ page, errors }) => {
      await start(page, data);
      await page.getByRole('button', { name: 'Start Circuit' }).click();
      await page.waitForTimeout(1500);
      await expect(page.getByRole('button', { name: 'Start Circuit' })).toHaveCount(0);
      expect(errors).toEqual([]);
    });

    test('settings: every section', async ({ page, errors }) => {
      await start(page, data);
      await openSettings(page);
      for (const section of SETTINGS_SECTIONS) {
        await page.getByRole('button', { name: section }).click();
        await page.waitForTimeout(200);
      }
      await expect(page.getByRole('button', { name: /Backup Now/ })).toBeVisible();
      expect(errors).toEqual([]);
    });

    test('data sheet: export and import tabs', async ({ page, errors }) => {
      await start(page, data);
      await openDataSheet(page, 'export');
      await page.getByRole('button', { name: /Import/ }).first().click();
      await expect(page.getByText(/Import from ZIP/)).toBeVisible();
      expect(errors).toEqual([]);
    });

    test('data sheet from "Export All Data (ZIP)"', async ({ page, errors }) => {
      await start(page, data);
      await openSettings(page);
      await page.getByRole('button', { name: '💾 Data' }).click();
      await page.getByRole('button', { name: 'Export All Data (ZIP)' }).click();
      await expect(page.getByText(/Backup as ZIP/).first()).toBeVisible();
      expect(errors).toEqual([]);
    });

    test('privacy policy', async ({ page, errors }) => {
      await start(page, data);
      await openSettings(page);
      await page.getByRole('button', { name: '💾 Data' }).click();
      await page.getByRole('button', { name: 'Privacy Policy' }).click();
      await page.waitForTimeout(300);
      await expect(page.getByText('What We Collect')).toBeVisible();
      expect(errors).toEqual([]);
    });

    test('light mode toggle', async ({ page, errors }) => {
      await start(page, data);
      await page.locator('button', { hasText: '☀️' }).first().click();
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe('light');
      await tap(page, /recent history/);
      expect(errors).toEqual([]);
    });
  });
}
