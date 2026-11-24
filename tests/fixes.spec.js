// A PIN that locks the whole app (added by the UI review fixes; an expected
// failure on a build without them), the wait after 5 wrong PINs, Undo for a
// deleted note, and Session Notes that keep only the last 20.
const { test, expect, readStorage, seedStorage, settle } = require('./fixtures');
const { UI_FIXES, SAMPLE, RAW, start, open, tap, logMovement, openSettings, openDataSheet, saveNote } = require('./app');

const PIN = '2468';

async function setPin(page, pin) {
  await openSettings(page);
  await page.getByRole('button', { name: '🔒 Privacy' }).click();
  await page.getByRole('button', { name: 'Set a PIN' }).click();
  const boxes = page.locator('input[type="password"]');
  await boxes.nth(0).fill(pin);
  await boxes.nth(1).fill(pin);
  await page.getByRole('button', { name: 'Set PIN', exact: true }).click();
  await settle(page);
}

test('a PIN locks the whole app when it is opened again', async ({ page, errors }) => {
  test.fail(!UI_FIXES, 'Known gap before the UI review fixes: the PIN does not lock the whole app on open. Remove this line when the fix lands.');
  await start(page);
  await setPin(page, PIN);
  const { vs_app_pin: stored } = await readStorage(page, ['vs_app_pin']);
  expect(stored, 'a PIN is saved').toBeTruthy();
  expect(String(stored)).not.toContain(PIN);

  await page.reload();
  await open(page);
  const lock = page.getByRole('dialog', { name: 'Workout Life is locked' });
  await expect(lock).toBeVisible();

  // A wrong PIN keeps it locked.
  await lock.getByLabel('PIN').fill('1357');
  await lock.getByLabel('PIN').press('Enter');
  await expect(lock.getByRole('alert')).toContainText("didn't match");
  await expect(lock).toBeVisible();

  // The right PIN opens it.
  await lock.getByLabel('PIN').fill(PIN);
  await expect(lock).toHaveCount(0);
  await expect(page.getByText("Log today's movement")).toBeVisible();
  expect(errors).toEqual([]);
});

test('without a PIN the app opens straight away', async ({ page, errors }) => {
  await start(page);
  await expect(page.getByRole('dialog', { name: /is locked/ })).toHaveCount(0);
  await expect(page.getByText("Log today's movement")).toBeVisible();
  expect(errors).toEqual([]);
});

test('Session Notes keep the last 20 notes and drop the oldest', async ({ page, errors }) => {
  await start(page);
  for (let i = 1; i <= 21; i++) await saveNote(page, `Note number ${i}`);
  await settle(page);
  await page.reload();
  await open(page);
  const { vs_workout_notes_general: notes } = await readStorage(page, ['vs_workout_notes_general']);
  const texts = (notes || []).map((n) => n.text);
  expect(texts, JSON.stringify(texts)).toHaveLength(20);
  expect(texts).toContain('Note number 21');
  expect(texts).not.toContain('Note number 1');
  expect(errors).toEqual([]);
});

test('five wrong PINs make you wait 30 seconds, even after reopening', async ({ page, errors }) => {
  test.fail(!UI_FIXES, 'Known gap before the UI review fixes: there is no whole-app PIN lock to try. Remove this line when the fix lands.');
  await page.clock.install({ time: new Date('2026-11-24T20:00:00Z') });
  await start(page);
  await setPin(page, PIN);
  await page.reload();
  await open(page);
  const lock = page.getByRole('dialog', { name: 'Workout Life is locked' });
  const box = lock.getByLabel('PIN');
  await expect(lock).toBeVisible();
  for (let i = 0; i < 5; i++) {
    await box.fill('1357');
    await box.press('Enter');
  }
  await expect(lock.getByRole('alert')).toContainText('Too many wrong tries. Wait 30 seconds');
  await expect(box).toBeDisabled();

  // Closing and opening the app does not reset the wait.
  await page.reload();
  await open(page);
  await expect(lock).toBeVisible();
  await expect(box).toBeDisabled();

  await page.clock.fastForward(31000);
  await expect(box).toBeEnabled();
  await box.fill(PIN);
  await expect(lock).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a deleted session note can be brought back with Undo', async ({ page, errors }) => {
  test.fail(!UI_FIXES, 'Known gap before the UI review fixes: deleting a note cannot be undone. Remove this line when the fix lands.');
  await start(page);
  await saveNote(page, 'Felt strong on squats');
  await page.getByRole('button', { name: 'Delete note' }).first().click({ timeout: 5000 });
  await expect(page.getByRole('status').filter({ hasText: 'Note deleted.' })).toBeVisible();
  let { vs_workout_notes_general: notes } = await readStorage(page, ['vs_workout_notes_general']);
  expect((notes || []).map((n) => n.text)).not.toContain('Felt strong on squats');

  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
  await settle(page);
  ({ vs_workout_notes_general: notes } = await readStorage(page, ['vs_workout_notes_general']));
  expect(notes.map((n) => n.text)).toContain('Felt strong on squats');
  expect(errors).toEqual([]);
});

test('a damaged backup restores only its good entries and the app keeps working', async ({ page, errors }, testInfo) => {
  test.skip(!UI_FIXES, 'The JSON backup format exists only on the build with the UI review fixes.');
  const JSZip = require('jszip');
  const fs = require('fs');
  const good = { id: 9001, date: '2026-11-20', type: 'walk', duration: 30, feel: 'good' };
  const zip = new JSZip();
  zip.file('workouts.json', JSON.stringify([
    good,
    null,
    'not an entry',
    { id: 9002, date: 'yesterday', type: 'run', duration: 20 },
    { id: 9003, date: '2026-11-21', type: 'lift', exercises: 'not a list' },
    { id: 9004, date: '2026-11-22', type: { nested: true } },
  ]));
  zip.file('session_notes.json', 'this is not JSON {');
  const file = testInfo.outputPath('damaged.zip');
  fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer' }));

  await start(page);
  await openDataSheet(page, 'import');
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByText(/Import from ZIP/).first().click(),
  ]);
  await chooser.setFiles(file);
  await settle(page, 900);
  await page.reload();
  await open(page);

  const { ft_workouts: workouts } = await readStorage(page, ['ft_workouts']);
  const ids = (workouts || []).map((w) => w.id);
  expect(ids, JSON.stringify(workouts)).toContain(9001);
  for (const bad of [9002, 9003, 9004]) expect(ids).not.toContain(bad);
  await expect(page.getByText("Log today's movement")).toBeVisible();
  expect(errors).toEqual([]);
});

test('a movement logged for yesterday at 8:30 PM is dated the local yesterday', async ({ page, errors }) => {
  test.fail(!UI_FIXES, 'Known gap before the UI review fixes: there is no way to log a movement for yesterday. Remove this line when the fix lands.');
  // 8:30 PM Pacific on Dec 1 is already Dec 2 in UTC, so a UTC "yesterday" would be Dec 1.
  await page.clock.install({ time: new Date('2026-12-02T04:30:00Z') });
  await start(page);
  await page.getByRole('button', { name: 'Yesterday', exact: true }).click({ timeout: 5000 });
  await logMovement(page, { type: 'Walk', minutes: 20 });
  const { ft_workouts: workouts } = await readStorage(page, ['ft_workouts']);
  const walk = (workouts || []).find((w) => w.type === 'walk');
  expect(walk, JSON.stringify(workouts)).toBeTruthy();
  expect(walk.date).toBe('2026-11-30');
  expect(errors).toEqual([]);
});

test('a past entry deleted from history can be brought back with Undo', async ({ page, errors }) => {
  test.fail(!UI_FIXES, 'Known gap before the UI review fixes: past entries cannot be deleted from history. Remove this line when the fix lands.');
  await start(page, SAMPLE);
  const before = (await readStorage(page, ['ft_workouts'])).ft_workouts.length;
  await tap(page, /Show recent history/);
  await page.getByRole('button', { name: /^Delete / }).first().click({ timeout: 5000 });
  await expect(page.getByRole('status').filter({ hasText: 'Entry deleted.' })).toBeVisible();
  await settle(page);
  expect((await readStorage(page, ['ft_workouts'])).ft_workouts).toHaveLength(before - 1);
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
  await settle(page);
  expect((await readStorage(page, ['ft_workouts'])).ft_workouts).toHaveLength(before);
  expect(errors).toEqual([]);
});

test.describe('back-up reminder', () => {
  test.skip(!UI_FIXES, 'The reminder exists only on the build with the UI review fixes.');
  const NOW = new Date('2026-11-24T20:00:00Z');
  const tenWalks = Array.from({ length: 10 }, (_, i) => ({ id: 1795000000000 + i, date: `2026-11-${String(10 + i).padStart(2, '0')}`, type: 'walk', duration: 20, feel: 'good' }));
  const daysAgo = (n) => String(NOW.getTime() - n * 864e5);

  test('shows once the last backup is more than two weeks old', async ({ page }) => {
    await page.clock.install({ time: NOW });
    await seedStorage(page, { ft_workouts: tenWalks }, { ...RAW, wl_last_backup: daysAgo(15) });
    await open(page);
    await expect(page.getByRole('note').filter({ hasText: "It's been more than two weeks since your last backup." })).toBeVisible();
  });

  test('stays away after a recent backup', async ({ page }) => {
    await page.clock.install({ time: NOW });
    await seedStorage(page, { ft_workouts: tenWalks }, { ...RAW, wl_last_backup: daysAgo(3) });
    await open(page);
    await expect(page.getByText("Log today's movement")).toBeVisible();
    await expect(page.getByText('Back up your log')).toHaveCount(0);
  });
});
