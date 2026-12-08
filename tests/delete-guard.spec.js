// Delete protection (victis-delete-guard.js, the shared _kits/delete-guard kit): the optional delete PIN asked
// before anything is deleted, and Recently deleted, which keeps what's deleted for 30 days on this phone.
// Derek, 2026-12-08: "Add it to all apps". Made-up workouts and notes only.
const { test, expect, readStorage, settle } = require('./fixtures');
const { start, open, openSettings, openDataSheet, logMovement, saveNote, notesBox } = require('./app');

const APP = 'victis-workout-life';
const TRASH = `victis-delete-guard.${APP}.trash`;
const NOTES = 'vs_workout_notes_general';

const pinSheet = (page) => page.locator('.vdg-back[data-vdg="pin"]');
const trashLen = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]').length, TRASH);

async function openCard(page) {
  if (await page.locator('#guard-card').isVisible()) return page.locator('#guard-card');
  await openSettings(page);
  await page.getByRole('button', { name: '💾 Data' }).click();
  await expect(page.locator('#guard-card')).toBeVisible();
  return page.locator('#guard-card');
}
async function setPin(page, pin) {
  const card = await openCard(page);
  await card.locator('[data-act="guard-settings"]').click();
  const s = page.locator('.vdg-back[data-vdg="settings"]');
  await s.getByRole('button', { name: 'Set a PIN' }).click();
  const set = page.locator('.vdg-back[data-vdg="set-pin"]');
  await set.locator('input').nth(0).fill(pin);
  await set.locator('input').nth(1).fill(pin);
  await set.getByRole('button', { name: 'Save the PIN' }).click();
  await expect(set).toHaveCount(0);
  await s.getByRole('button', { name: 'Close' }).click();
  await expect(card).toContainText('Delete PIN is on.');
}
async function typePin(page, pin) {
  await pinSheet(page).locator('input').fill(pin);
  await pinSheet(page).getByRole('button', { name: 'Delete' }).click();
}
async function openTrash(page) {
  const card = await openCard(page);
  await card.locator('[data-act="guard-trash"]').click();
  return page.locator('.vdg-back[data-vdg="trash"]');
}

test("Settings has Delete protection; a wrong PIN deletes nothing, the right one does, and Recently deleted brings the workout back", async ({ page, errors, blocked }) => {
  await start(page);
  await logMovement(page, { type: 'Walk', minutes: 25 });
  expect((await readStorage(page, ['ft_workouts'])).ft_workouts).toHaveLength(1);

  const card = await openCard(page);
  await expect(card).toContainText('An optional PIN before anything is deleted, and Recently deleted keeps what you delete for 30 days, on this phone only.');
  await expect(card).toContainText('Delete PIN is off.');
  await expect(card).toContainText('Nothing in Recently deleted.');
  await setPin(page, '2580');
  expect(await page.evaluate((k) => localStorage.getItem(k), `victis-delete-guard.${APP}.pin`)).not.toContain('2580');
  await open(page);

  await page.getByRole('button', { name: 'Undo Walk' }).click();
  await expect(pinSheet(page)).toContainText('To delete this walk entry, enter the delete PIN.');
  await typePin(page, '0000');
  await expect(pinSheet(page)).toContainText("That PIN isn't right.");
  await pinSheet(page).getByRole('button', { name: 'Cancel' }).click();
  await settle(page);
  expect((await readStorage(page, ['ft_workouts'])).ft_workouts).toHaveLength(1);
  expect(await trashLen(page)).toBe(0);

  await page.getByRole('button', { name: 'Undo Walk' }).click();
  await typePin(page, '2580');
  await settle(page);
  expect((await readStorage(page, ['ft_workouts'])).ft_workouts || []).toHaveLength(0);
  await expect(page.getByRole('button', { name: 'Undo Walk' })).toHaveCount(0);

  const trash = await openTrash(page);
  await expect(trash).toContainText('Workout: Walk, 25 min (');
  await trash.getByRole('button', { name: /^Bring back Workout: Walk/ }).click();
  await expect(trash).toContainText('Brought back: Workout: Walk');
  await trash.getByRole('button', { name: 'Close' }).click();
  await settle(page);
  const back = (await readStorage(page, ['ft_workouts'])).ft_workouts;
  expect(back).toHaveLength(1);
  expect(back[0]).toMatchObject({ type: 'walk', duration: '25' });
  await open(page);
  await expect(page.getByRole('button', { name: 'Undo Walk' })).toBeVisible();
  expect(errors).toEqual([]);
  expect(blocked).toEqual([]);
});

test('a deleted session note waits in Recently deleted and comes back, on screen and in storage', async ({ page, errors }) => {
  await start(page);
  await saveNote(page, 'Example: left knee sore on squats');
  await page.getByRole('button', { name: 'Delete note' }).first().click();
  await settle(page);
  expect((await readStorage(page, [NOTES]))[NOTES]).toEqual([]);
  expect(await trashLen(page)).toBe(1);
  const trash = await openTrash(page);
  await trash.getByRole('button', { name: /^Bring back Session note: Example: left knee sore/ }).click();
  await expect(trash).toContainText('Brought back:');
  await trash.getByRole('button', { name: 'Close' }).click();
  await settle(page);
  expect((await readStorage(page, [NOTES]))[NOTES].map((n) => n.text)).toEqual(['Example: left knee sore on squats']);
  await page.keyboard.press('Escape');
  await open(page);
  await expect(page.getByText('Example: left knee sore on squats')).toBeVisible();
  // Bringing it back again is harmless: it's already there.
  expect(await trashLen(page)).toBe(0);
  expect(errors).toEqual([]);
});

test('the oldest note pushed out by a 21st waits in Recently deleted', async ({ page, errors }) => {
  const twenty = Array.from({ length: 20 }, (_, i) => ({ text: `Example note ${20 - i}`, date: `2026-11-${String(30 - i).padStart(2, '0')}`, time: '07:00' }));
  await start(page, { [NOTES]: twenty });
  await saveNote(page, 'Example note 21');
  await settle(page);
  const notes = (await readStorage(page, [NOTES]))[NOTES];
  expect(notes).toHaveLength(20);
  expect(notes.map((n) => n.text)).not.toContain('Example note 1');
  const kept = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), TRASH);
  expect(kept).toHaveLength(1);
  expect(kept[0].data.item.text).toBe('Example note 1');
  expect(errors).toEqual([]);
});

test('notes of yours that a restored backup pushes past the last 20 wait in Recently deleted', async ({ page, errors }, testInfo) => {
  const JSZip = require('jszip');
  const fs = require('fs');
  const mine = Array.from({ length: 20 }, (_, i) => ({ text: `Mine ${i + 1}`, date: `2026-10-${String(i + 1).padStart(2, '0')}`, time: '07:00' }));
  const zip = new JSZip();
  zip.file('session_notes.json', JSON.stringify([{ text: 'From the backup', date: '2026-11-30', time: '08:00' }]));
  const file = testInfo.outputPath('notes.zip');
  fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer' }));
  await start(page, { [NOTES]: mine });
  await openDataSheet(page, 'import');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByText(/Import from ZIP/).first().click()]);
  await chooser.setFiles(file);
  await settle(page, 900);
  const notes = (await readStorage(page, [NOTES]))[NOTES];
  expect(notes).toHaveLength(20);
  expect(notes[0].text).toBe('From the backup');
  const kept = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), TRASH);
  expect(kept.map((x) => x.data.item.text)).toEqual(['Mine 1']);
  expect(errors).toEqual([]);
});

test("when Recently deleted can't keep a copy (phone full), nothing is deleted", async ({ page }) => {
  await start(page);
  await saveNote(page, 'Must not be lost');
  await page.evaluate(() => {
    let i = 0, size = 1 << 20;
    while (size >= 256) { try { localStorage.setItem('junk' + i++, 'x'.repeat(size)); } catch (e) { size >>= 1; } }
  });
  await page.getByRole('button', { name: 'Delete note' }).first().click();
  await expect(page.getByRole('alert').filter({ hasText: 'nothing was deleted' })).toBeVisible();
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('junk')).forEach((k) => localStorage.removeItem(k)));
  expect((await readStorage(page, [NOTES]))[NOTES].map((n) => n.text)).toEqual(['Must not be lost']);
  await expect(page.getByText('Must not be lost')).toBeVisible();
});

test('Android Back closes the PIN sheet first and deletes nothing; the app lock PIN is untouched', async ({ page, errors }) => {
  await start(page);
  await saveNote(page, 'Back button note');
  await setPin(page, '2468');
  await open(page);
  await page.getByRole('button', { name: 'Delete note' }).first().click();
  await expect(pinSheet(page)).toBeVisible();
  const handled = await page.evaluate(() => {
    const ev = new CustomEvent('victisandroidback', { cancelable: true });
    window.dispatchEvent(ev);
    return ev.defaultPrevented;
  });
  expect(handled).toBe(true);
  await expect(pinSheet(page)).toHaveCount(0);
  await settle(page);
  expect((await readStorage(page, [NOTES]))[NOTES].map((n) => n.text)).toEqual(['Back button note']);
  expect(await page.evaluate(() => localStorage.getItem('vs_app_pin'))).toBeNull();
  await expect(notesBox(page)).toBeVisible();
  expect(errors).toEqual([]);
});
