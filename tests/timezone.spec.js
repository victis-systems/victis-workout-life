// Something done in the evening in a US time zone belongs to that local day,
// not to the next one (which is where UTC already is).
const { test, expect, readStorage, settle } = require('./fixtures');
const { start, logMovement } = require('./app');

// 8:30 PM on Monday, November 30 in Los Angeles is already December 1 in UTC.
const EVENING_LAST_DAY = new Date('2026-12-01T04:30:00Z');

test.use({ timezoneId: 'America/Los_Angeles' });

test('the test browser really is on Pacific time', async ({ page }) => {
  await page.clock.install({ time: EVENING_LAST_DAY });
  await page.goto('/manifest.json');
  expect(await page.evaluate(() => new Date().getDate())).toBe(30);
});

test('a movement logged on the evening of Nov 30 is dated Nov 30', async ({ page }) => {
  await page.clock.install({ time: EVENING_LAST_DAY });
  await start(page);
  await logMovement(page, { type: 'Run', minutes: 25, feel: 'Okay' });
  await settle(page);
  const { ft_workouts: saved } = await readStorage(page, ['ft_workouts']);
  expect(saved && saved.length, 'nothing was saved').toBe(1);
  expect(saved[0].date).toBe('2026-11-30');
});

test('a session note written on the evening of Nov 30 is dated Nov 30', async ({ page }) => {
  await page.clock.install({ time: EVENING_LAST_DAY });
  await start(page);
  await page.locator('input, textarea').first().fill('Short run, legs heavy');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await settle(page);
  const { vs_workout_notes_general: notes } = await readStorage(page, ['vs_workout_notes_general']);
  expect(notes && notes[0] && notes[0].date).toBe('2026-11-30');
});

test('on the evening of Nov 30, a movement logged that day counts as today and keeps the streak', async ({ page }) => {
  await page.clock.install({ time: EVENING_LAST_DAY });
  await start(page, {
    ft_workouts: [
      { id: 1, date: '2026-11-29', type: 'walk', duration: '20', feel: 'Good' },
      { id: 2, date: '2026-11-30', type: 'lift', duration: '40', feel: 'Good' },
    ],
  });
  await expect(page.getByText('Logged today')).toBeVisible();
  await expect(page.getByText('Lift logged')).toBeVisible();
  await expect(page.getByText('day streak').locator('..')).toContainText('2');
});
