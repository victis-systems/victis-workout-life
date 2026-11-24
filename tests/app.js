// Workout Life specifics: how to open it, how to move around, and sample data.
const fs = require('fs');
const path = require('path');
const { openApp, seedStorage } = require('./fixtures');

// The UI review fixes (PR "Workout Life: fixes from the UI review") change the
// screens: a whole-app PIN lock, a three-section Settings, no streak card before
// the first log, and a backup that carries movements and session notes. The
// tests run against either build of index.html. Known-bug notes are marked
// test.fail(!UI_FIXES, ...) so they flip to normal tests once those fixes land.
const UI_FIXES = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').includes('function WlAppLock(');

// The sections the Settings sheet shows in each build.
const SETTINGS_SECTIONS = UI_FIXES
  ? ['👤 General', '🔒 Privacy', '💾 Data']
  : ['👤 General', '🥗 Nutrition', '✂️ Training', '🔒 Privacy', '💾 Data'];

// Storage keys that hold the user's training. These are what a backup must keep.
const WORKOUT_KEYS = ['ft_workouts'];

// Movement entries are what Workout Life's own "Log today's movement" card saves
// (Workouts → logMovement in index.html): one entry per day.
const MOVEMENTS = [
  { id: 1793500000000, date: '2026-11-16', type: 'lift', duration: '45', feel: 'Good' },
  { id: 1793600000000, date: '2026-11-18', type: 'run', duration: '30', feel: 'Tough' },
  { id: 1793700000000, date: '2026-11-20', type: 'walk', duration: null, feel: null },
];

// Strength sets and cardio sessions are the detailed entries that Victis System
// saves and that a Victis backup ZIP brings into Workout Life (strength.csv and
// cardio.csv). Field names are the ones the ZIP backup writes.
const STRENGTH = [
  { id: 1793510000001, date: '2026-11-16', type: 'strength', exercise: 'Chest Press', machineCategory: 'Chest', machine: 'Chest Press Machine', sets: 3, reps: 10, weight: 120, restSecs: 90, note: 'Felt strong' },
  { id: 1793510000002, date: '2026-11-16', type: 'strength', exercise: 'Single Arm Row', machineCategory: 'Back', machine: 'Cable Row', sets: 3, reps: 12, weight: 50, leftWeight: 50, rightWeight: 45, restSecs: 60, note: '' },
  { id: 1793510000003, date: '2026-11-19', type: 'strength', exercise: 'Leg Press', machineCategory: 'Legs', machine: 'Leg Press Machine', sets: 4, reps: 8, weight: 200, restSecs: 120, note: '' },
];

const CARDIO = [
  { id: 1793610000001, date: '2026-11-18', type: 'cardio', cardioType: 'Treadmill', cardioExercise: 'Incline Walk', cardioSubType: 'Intervals', duration: 30, speed: 3.5, elevation: 8, distance: 1.75, rounds: 0, resistance: '', machineCals: 240, note: 'Easy pace' },
];

const SAMPLE = {
  ft_workouts: [...MOVEMENTS, ...STRENGTH, ...CARDIO],
};

// Skips the one-time welcome so tests land on the workout screen itself.
const RAW = { vs_welcome_seen: '1' };

/** Close any "Badge earned" pop-ups (they appear once workouts exist). */
async function dismissBadges(page) {
  for (let i = 0; i < 5; i++) {
    const b = page.getByRole('button', { name: 'I earned this ✓' });
    if (!(await b.count())) break;
    await b.first().click();
    await page.waitForTimeout(250);
  }
}

/** Open the app (already seeded) and clear the badge pop-ups. */
async function open(page) {
  await openApp(page);
  await dismissBadges(page);
}

async function start(page, data = {}) {
  await seedStorage(page, data, RAW);
  await open(page);
}

/** Log today's movement through the Workout screen's own card. */
async function logMovement(page, { type = 'Lift', minutes, feel } = {}) {
  await page.getByRole('button', { name: new RegExp(`^\\S+ ${type}$`) }).click();
  if (minutes) await minutesBox(page).fill(String(minutes));
  if (feel) await page.getByRole('button', { name: feel, exact: true }).click();
  await page.getByRole('button', { name: `Log ${type}` }).click();
  await page.waitForTimeout(400);
  await dismissBadges(page);
}

/** The minutes box on the "Log today's movement" card. */
function minutesBox(page) {
  return UI_FIXES ? page.getByLabel('Minutes', { exact: true }) : page.getByPlaceholder('Minutes (optional)');
}

/** The Session Notes text box. */
function notesBox(page) {
  return UI_FIXES ? page.getByLabel('Session note') : page.locator('input, textarea').first();
}

/** Write a session note and save it. */
async function saveNote(page, text) {
  await notesBox(page).fill(text);
  await page.getByRole('button', { name: 'Save', exact: true }).last().click();
  await page.waitForTimeout(150);
}

/** Tap a button by its visible text without waiting for scroll-into-view to settle. */
async function tap(page, text) {
  await page.locator('button').filter({ hasText: text }).first().dispatchEvent('click');
  await page.waitForTimeout(250);
}

/** Open the profile and settings sheet (the first gear in the header). */
async function openSettings(page) {
  await page.locator('button', { hasText: '⚙' }).first().click();
  await page.getByRole('button', { name: '💾 Data' }).waitFor();
}

/** Open the Data sheet from settings (backup, restore and CSV files). */
async function openDataSheet(page, which = 'export') {
  await openSettings(page);
  await page.getByRole('button', { name: '💾 Data' }).click();
  await page.getByRole('button', { name: which === 'import' ? /Restore from Backup/ : /Backup Now/ }).click();
  await page.getByText(which === 'import' ? /Import from ZIP/ : /Backup as ZIP/).first().waitFor();
}

/** The words under the streak number: they change with the count on the fixed build. */
const STREAK_LABEL = /^(day streak|days in a row|Log today to start a streak)$/;

module.exports = { UI_FIXES, STREAK_LABEL, SETTINGS_SECTIONS, minutesBox, notesBox, saveNote, WORKOUT_KEYS, MOVEMENTS, STRENGTH, CARDIO, SAMPLE, RAW, start, open, dismissBadges, logMovement, tap, openSettings, openDataSheet };
