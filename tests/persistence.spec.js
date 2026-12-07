// What you enter is still there after the app is closed and opened again.
const { test, expect, readStorage, settle, contains } = require('./fixtures');
const { UI_FIXES, SETTINGS_SECTIONS, SAMPLE, WORKOUT_KEYS, start, open, logMovement, tap, notesBox } = require('./app');

/** Today's date on the test browser's own clock, as the app writes it (local, YYYY-MM-DD). */
const localDay = (page) => page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });

test('a movement logged by hand survives a reload', async ({ page, errors }) => {
  await start(page);
  await logMovement(page, { type: 'Lift', minutes: 45, feel: 'Good' });
  await expect(page.getByText('Lift logged')).toBeVisible();
  await settle(page);

  await page.reload();
  await open(page);
  const day = await localDay(page);
  const { ft_workouts: saved } = await readStorage(page, ['ft_workouts']);
  expect(saved, `ft_workouts: ${JSON.stringify(saved)}`).toHaveLength(1);
  expect(contains(saved, [{ date: day, type: 'lift', duration: 45, feel: 'Good' }]), JSON.stringify(saved)).toBe(true);

  await expect(page.getByText('Lift logged')).toBeVisible();
  await expect(page.getByText(/45 min(utes)? · Good/)).toBeVisible();
  await expect(page.getByText('Logged today')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a session note survives a reload', async ({ page, errors }) => {
  await start(page);
  await notesBox(page).fill('Left knee a bit sore, go lighter on squats');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await settle(page);
  await page.reload();
  await open(page);
  await expect(page.getByText('Left knee a bit sore, go lighter on squats')).toBeVisible();
  const { vs_workout_notes_general: notes } = await readStorage(page, ['vs_workout_notes_general']);
  expect(contains(notes, [{ text: 'Left knee a bit sore, go lighter on squats', date: await localDay(page) }])).toBe(true);
  expect(errors).toEqual([]);
});

test('saved workouts are unchanged after browsing every screen and reloading', async ({ page, errors }) => {
  await start(page, SAMPLE);
  await tap(page, /recent history/);
  await page.locator('button', { hasText: '⚙' }).first().click();
  for (const section of [...SETTINGS_SECTIONS.slice(1), SETTINGS_SECTIONS[0]]) {
    await page.getByRole('button', { name: section }).click();
  }
  await page.getByRole('button', { name: 'Cancel' }).click();
  await settle(page);
  await page.reload();
  await open(page);
  const saved = await readStorage(page, WORKOUT_KEYS);
  for (const key of WORKOUT_KEYS) {
    expect(saved[key], `${key} changed`).toEqual(SAMPLE[key]);
  }
  await tap(page, /recent history/);
  await expect(page.getByText('Run').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('undoing today\'s movement keeps the other entries saved for today', async ({ page }) => {
  test.fail(!UI_FIXES, 'Known bug (found by this suite): the Undo button on "… logged" (Workouts in index.html) runs setWorkouts(prev=>prev.filter(w=>w.date!==todayStr)), which also deletes every strength set and cardio session saved for today (for example from a restored Victis backup). Remove this line when the fix lands.');
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  const movement = { id: 1793900000000, date: today, type: 'lift', duration: '40', feel: 'Good' };
  const set = { ...SAMPLE.ft_workouts.find((w) => w.type === 'strength'), id: 1793900000001, date: today };
  await start(page, { ft_workouts: [movement, set] });
  await expect(page.getByText('Lift logged')).toBeVisible();
  await page.getByRole('button', { name: /^Undo( Lift)?$/ }).first().click();
  await settle(page);
  const { ft_workouts: saved } = await readStorage(page, ['ft_workouts']);
  expect(saved.map((w) => w.id), 'entries left after Undo').toEqual([set.id]);
});
