// A PIN that locks the whole app (added by the UI review fixes; an expected
// failure on a build without them) and Session Notes that keep only the last 20.
const { test, expect, readStorage, settle } = require('./fixtures');
const { UI_FIXES, start, open, openSettings, saveNote } = require('./app');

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
