// Breaks found by attacking the app on purpose, one test each. Every test here
// failed on the build before its fix and passes with it.
//
// - Damaged saved data (wrong shape, empty items, a date that isn't text) made
//   the app stop at "Something went wrong" every time it opened.
// - The PIN lock's 5-try limit could be skipped: typing a PIN without pressing
//   Unlock was never counted, and reopening the app started the count again.
// - The streak counted "yesterday" as 24 hours back, which is the wrong day
//   around a daylight-saving change, and one entry dated after today (a phone
//   clock that was wrong) set the streak to 0.
// - Two open copies of the web app each saved their own list, so one wiped out
//   what was logged in the other.
// - Restore unpacked any ZIP whole into memory, however big (a zip bomb, or the
//   wrong ZIP), crashed when a saved entry had no date, and turned light mode
//   off when the backup's settings didn't mention it.
const fs = require('fs');
const JSZip = require('jszip');
const { test, expect, seedStorage, readStorage, settle } = require('./fixtures');
const { RAW, STREAK_LABEL, start, open, openSettings, openDataSheet, logMovement, saveNote, dismissBadges } = require('./app');

const CRASH = 'Something went wrong';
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

/** Write a ZIP made of `files` ({ name: text }) and return its path. */
async function makeZip(testInfo, name, files, options = {}) {
  const zip = new JSZip();
  for (const [n, text] of Object.entries(files)) zip.file(n, text);
  const file = testInfo.outputPath(name);
  fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer', ...options }));
  return file;
}

/** Pick `file` in the Restore sheet's "Import from ZIP". */
async function pickZip(page, file) {
  await openDataSheet(page, 'import');
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByText(/Import from ZIP/).first().click(),
  ]);
  await chooser.setFiles(file);
  await settle(page, 900);
}

// ---- Damaged saved data ----------------------------------------------------

const DAMAGED = {
  'the movement log is not a list': { raw: { ft_workouts: '{"date":"2026-11-20"}' } },
  'the movement log is text': { raw: { ft_workouts: '"oops"' } },
  'the movement log has empty and broken entries': {
    data: { ft_workouts: [null, 5, 'walk', [], { id: 3, date: 20261120, type: 'walk' }, { id: 4, date: '2026-11-19', type: 'run', duration: '20' }] },
  },
  'the settings are empty (null)': { raw: { ft_profile: 'null' } },
  'the badge lists are empty (null)': { raw: { ft_badges: 'null', ft_badges_shown: 'null' } },
  'the session notes are empty (null)': { raw: { vs_workout_notes_general: 'null' } },
  'the session notes are not a list': { raw: { vs_workout_notes_general: '{"text":"hi"}' } },
  'a session note has no text': { data: { vs_workout_notes_general: [null, { text: { bold: 'x' }, date: '2026-11-19' }, { text: 'Kept note', date: '2026-11-19' }] } },
};

for (const [name, { data = {}, raw = {} }] of Object.entries(DAMAGED)) {
  test(`the app still opens when ${name}`, async ({ page, errors }) => {
    await seedStorage(page, data, { ...RAW, ...raw });
    await open(page);
    await expect(page.getByText(CRASH)).toHaveCount(0);
    await expect(page.getByText(/Log (today's|another) movement/)).toBeVisible();
    // Logging still works and is kept.
    await logMovement(page, { type: 'Walk', minutes: 10 });
    await settle(page);
    const { ft_workouts: saved } = await readStorage(page, ['ft_workouts']);
    expect((saved || []).some((w) => w && w.type === 'walk' && w.duration === '10')).toBe(true);
    await expect(page.getByText(CRASH)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('good entries next to broken ones still show in the history', async ({ page }) => {
  await seedStorage(page, DAMAGED['the movement log has empty and broken entries'].data, RAW);
  await open(page);
  await page.getByRole('button', { name: /Show recent history/ }).click();
  await expect(page.getByText(/Nov 19.* · 20 min/)).toBeVisible();
  await expect(page.getByText(CRASH)).toHaveCount(0);
});

test('a damaged session note list still shows the good notes', async ({ page }) => {
  await seedStorage(page, DAMAGED['a session note has no text'].data, RAW);
  await open(page);
  await expect(page.getByText('Kept note')).toBeVisible();
});

// ---- PIN lock ----------------------------------------------------------------

test('wrong PINs typed without pressing Unlock count, and reopening does not reset the count', async ({ page, errors }) => {
  await page.clock.install({ time: new Date('2026-11-24T20:00:00Z') });
  await start(page);
  await setPin(page, PIN);
  await page.reload();
  await open(page);
  const lock = page.getByRole('dialog', { name: 'Workout Life is locked' });
  const box = lock.getByLabel('PIN');
  await expect(lock).toBeVisible();

  // Four wrong PINs, typed in full but never sent with Unlock or Enter.
  for (const wrong of ['1357', '1111', '2222', '3333']) {
    await box.fill(wrong);
    await expect(lock).toBeVisible();
  }
  // Close and open the app again, then one more wrong PIN.
  await page.reload();
  await open(page);
  await expect(lock).toBeVisible();
  await box.fill('4444');
  await expect(lock.getByRole('alert')).toContainText('Too many wrong tries. Wait 30 seconds');
  await expect(box).toBeDisabled();

  // The right PIN still opens it once the wait is over.
  await page.clock.fastForward(31000);
  await expect(box).toBeEnabled();
  await box.fill(PIN);
  await expect(lock).toHaveCount(0);
  expect(errors).toEqual([]);
});

// ---- Streak and dates ----------------------------------------------------------

async function expectStreak(page, n) {
  await expect(page.getByText(STREAK_LABEL)).toHaveText(n === 1 ? 'day streak' : 'days in a row');
  await expect(page.getByText(STREAK_LABEL).locator('..')).toContainText(String(n));
}

test('the streak keeps going late on the night the clocks go back', async ({ page }) => {
  // 11:30 PM on Sunday, November 1, 2026 in Los Angeles (the day is 25 hours long).
  await page.clock.install({ time: new Date('2026-11-02T07:30:00Z') });
  await start(page, {
    ft_workouts: [
      { id: 1, date: '2026-10-30', type: 'walk', duration: '20', feel: 'Good' },
      { id: 2, date: '2026-10-31', type: 'lift', duration: '40', feel: 'Good' },
    ],
  });
  await expectStreak(page, 2);
});

test('the streak keeps going just after midnight the day after the clocks go forward', async ({ page }) => {
  // 12:30 AM on Monday, March 9, 2026 in Los Angeles (Sunday was 23 hours long).
  await page.clock.install({ time: new Date('2026-03-09T07:30:00Z') });
  await start(page, {
    ft_workouts: [
      { id: 1, date: '2026-03-07', type: 'walk', duration: '20', feel: 'Good' },
      { id: 2, date: '2026-03-08', type: 'run', duration: '25', feel: 'Okay' },
    ],
  });
  await expectStreak(page, 2);
});

test('an entry dated after today does not set the streak to 0', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-20T18:00:00Z') });
  await start(page, {
    ft_workouts: [
      { id: 1, date: '2026-11-18', type: 'walk', duration: '20', feel: 'Good' },
      { id: 2, date: '2026-11-19', type: 'run', duration: '25', feel: 'Okay' },
      { id: 3, date: '2027-06-01', type: 'lift', duration: '30', feel: 'Good' },
    ],
  });
  await expectStreak(page, 2);
});

// ---- Two copies open ---------------------------------------------------------

test('two open copies of the web app do not wipe out each other\'s movements and notes', async ({ page, context }) => {
  await seedStorage(page, {}, RAW);
  await open(page);
  const other = await context.newPage();
  await open(other);

  await logMovement(page, { type: 'Walk', minutes: 15 });
  await saveNote(page, 'Logged on the first copy');
  await settle(page, 800);
  await dismissBadges(other);
  await logMovement(other, { type: 'Run', minutes: 25 });
  await saveNote(other, 'Logged on the second copy');
  await settle(other, 800);

  await page.reload();
  await open(page);
  const { ft_workouts: saved, vs_workout_notes_general: notes } = await readStorage(page, ['ft_workouts', 'vs_workout_notes_general']);
  const types = (saved || []).map((w) => w.type).sort();
  expect(types, JSON.stringify(saved)).toEqual(['run', 'walk']);
  const texts = (notes || []).map((n) => n.text);
  expect(texts).toContain('Logged on the first copy');
  expect(texts).toContain('Logged on the second copy');
  await other.close();
});

// ---- Restore ---------------------------------------------------------------

test('a ZIP that unpacks far too big is refused and changes nothing', async ({ page, errors }, testInfo) => {
  // Tiny on disk, 25 MB once unpacked: a small zip bomb.
  const padded = '[{"id":9101,"date":"2026-11-20","type":"walk","duration":"30"}' + ' '.repeat(25 * 1024 * 1024) + ']';
  const file = await makeZip(testInfo, 'too-big.zip', { 'workouts.json': padded }, { compression: 'DEFLATE' });
  expect(fs.statSync(file).size).toBeLessThan(1024 * 1024);

  await start(page);
  await pickZip(page, file);
  await expect(page.getByText(/too big to be a Workout Life backup/)).toBeVisible();
  await page.reload();
  await open(page);
  const { ft_workouts: saved } = await readStorage(page, ['ft_workouts']);
  expect((saved || []).map((w) => w.id)).not.toContain(9101);
  await expect(page.getByText(CRASH)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('restore works when a saved entry has no date', async ({ page, errors }, testInfo) => {
  const file = await makeZip(testInfo, 'backup.zip', {
    'workouts.json': JSON.stringify([{ id: 9201, date: '2026-11-20', type: 'walk', duration: '30', feel: 'Good' }]),
  });
  await start(page, { ft_workouts: [{ id: 5, type: 'walk', duration: '10' }] });
  await pickZip(page, file);
  await expect(page.getByText(CRASH)).toHaveCount(0);
  await page.reload();
  await open(page);
  const { ft_workouts: saved } = await readStorage(page, ['ft_workouts']);
  const ids = (saved || []).map((w) => w.id);
  expect(ids, JSON.stringify(saved)).toContain(9201);
  expect(ids).toContain(5);
  await expect(page.getByText(CRASH)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('restoring settings that say nothing about light mode leaves light mode on', async ({ page }, testInfo) => {
  const file = await makeZip(testInfo, 'settings.zip', { 'profile.json': JSON.stringify({ metric: false }) });
  await start(page, { ft_profile: { lightMode: true } });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await pickZip(page, file);
  await expect(page.getByText(/settings restored/)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});
