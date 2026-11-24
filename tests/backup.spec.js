// Back up, wipe the phone, restore: everything must come back.
const { test, expect, seedStorage, readStorage, settle, missing } = require('./fixtures');
const { UI_FIXES, SAMPLE, MOVEMENTS, STRENGTH, CARDIO, RAW, start, open, openDataSheet } = require('./app');

/** Make a backup through the app's own Backup button and return the file's path. */
async function makeBackup(page, testInfo) {
  await openDataSheet(page, 'export');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByText(/Backup as ZIP/).first().click(),
  ]);
  const file = testInfo.outputPath(download.suggestedFilename() || 'backup.zip');
  await download.saveAs(file);
  return file;
}

/** Pick `file` in the Restore sheet's "Import from ZIP" and wait for the result. */
async function importZip(page, file) {
  await openDataSheet(page, 'import');
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByText(/Import from ZIP/).first().click(),
  ]);
  await chooser.setFiles(file);
  await expect(page.getByText(/✓ (strength|movements|session notes)|imported/i).first()).toBeVisible();
  await settle(page, 600);
}

/** Start from an empty app (like a new phone) and restore `file` through the app's Restore button. */
async function restoreInto(page, file) {
  await seedStorage(page, {}, RAW);
  await open(page);
  await importZip(page, file);
  // Reload so we check what was saved, not just what is on screen.
  await page.reload();
  await open(page);
  return readStorage(page);
}

/**
 * Back up SAMPLE, restore it on an empty app, and list what did not come back:
 * for each record in `records`, the restored entry with the same date, type and
 * exercise is compared field by field, so a failure names the fields that were lost.
 */
async function roundTrip(page, testInfo, records) {
  await start(page, SAMPLE);
  const file = await makeBackup(page, testInfo);
  const restored = (await restoreInto(page, file)).ft_workouts || [];
  const name = (w) => w.exercise || w.cardioExercise || '';
  return records.flatMap((want) => {
    const label = `${want.date} ${want.type} ${name(want)}`.trim();
    const got = restored.find((w) => w.date === want.date && w.type === want.type && name(w) === name(want));
    if (!got) return [`${label}: not in the restored data`];
    return missing(got, want, label);
  });
}

test('backup downloads a file and restore reads it without errors', async ({ page, errors }, testInfo) => {
  await start(page, SAMPLE);
  const file = await makeBackup(page, testInfo);
  expect(require('fs').statSync(file).size).toBeGreaterThan(100);
  await restoreInto(page, file);
  expect(errors).toEqual([]);
});

test('backup then restore keeps the basics of every strength set', async ({ page }, testInfo) => {
  const basics = STRENGTH.map(({ date, type, exercise, sets, reps, weight, restSecs }) => ({ date, type, exercise, sets, reps, weight, restSecs }));
  const problems = await roundTrip(page, testInfo, basics);
  expect(problems, problems.join('\n')).toEqual([]);
});

test('backup then restore brings back every strength set whole', async ({ page }, testInfo) => {
  test.fail(!UI_FIXES, 'Known bug: strength.csv exports Category, Machine, Left, Right and Note, but the ZIP import (the strength branch next to loadAsync in index.html) only reads date, exercise, sets, reps, weight and rest, so machineCategory, machine, leftWeight, rightWeight and note are lost. Remove this line when the fix lands.');
  const strength = STRENGTH.map(({ id, ...rest }) => rest); // ids are not in the backup
  const problems = await roundTrip(page, testInfo, strength);
  expect(problems, problems.join('\n')).toEqual([]);
});

test('backup then restore brings back every cardio session whole', async ({ page }, testInfo) => {
  test.fail(!UI_FIXES, 'Known bug (found by this suite): cardio.csv exports Sub-type, but the ZIP import (the cardio branch next to loadAsync in index.html) never reads it, so cardioSubType is lost. Remove this line when the fix lands.');
  const cardio = CARDIO.map(({ id, ...rest }) => rest);
  const problems = await roundTrip(page, testInfo, cardio);
  expect(problems, problems.join('\n')).toEqual([]);
});

test('backup then restore brings back the movements logged in Workout Life', async ({ page }, testInfo) => {
  test.fail(!UI_FIXES, 'Known bug (found by this suite): the ZIP backup (search "VictisBackup_" in index.html) only writes entries whose type is "strength" or "cardio", but Workout Life\'s own "Log today\'s movement" card saves type "lift", "walk", "run" and so on, so none of them is in the backup. Remove this line when the fix lands.');
  const movements = MOVEMENTS.map(({ id, ...rest }) => rest);
  const problems = await roundTrip(page, testInfo, movements);
  expect(problems, problems.join('\n')).toEqual([]);
});

test('backup then restore brings back session notes', async ({ page }, testInfo) => {
  test.fail(!UI_FIXES, 'Known bug (found by this suite): session notes (storage key vs_workout_notes_general) are not in the ZIP backup at all. Remove this line when the fix lands.');
  const notes = [{ text: 'Go lighter on squats', date: '2026-11-20', time: '06:15 PM' }];
  await start(page, { ...SAMPLE });
  await page.evaluate((n) => localStorage.setItem('vs_workout_notes_general', JSON.stringify(n)), notes);
  const file = await makeBackup(page, testInfo);
  const restored = await restoreInto(page, file);
  const problems = missing(restored.vs_workout_notes_general, notes, 'vs_workout_notes_general');
  expect(problems, problems.join('\n')).toEqual([]);
});

test('restoring a backup twice does not duplicate anything', async ({ page }, testInfo) => {
  await start(page, SAMPLE);
  const file = await makeBackup(page, testInfo);
  const once = await restoreInto(page, file);
  expect((once.ft_workouts || []).length, 'the first restore brought nothing back').toBeGreaterThan(0);
  await importZip(page, file);
  const twice = await readStorage(page);
  for (const key of Object.keys(once)) {
    if (Array.isArray(once[key])) expect(twice[key].length, `${key} grew on a second restore`).toBe(once[key].length);
  }
});
