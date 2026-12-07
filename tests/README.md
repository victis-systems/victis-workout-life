# Tests

Browser tests for this app. They open the real `index.html` in headless Chromium at
phone width (390 px), in the America/Los_Angeles time zone, and never touch the
internet: every request that is not to the local test server is blocked. The app
downloads JSZip from cdnjs for backups, so the tests hand it the copy in
`node_modules` instead.

Nothing here ships with the app. GitHub runs these on every pull request
(`.github/workflows/tests.yml`).

## Run them

```
npm ci
npx playwright install chromium
npx playwright test
```

`npx playwright test --ui` shows each step in a browser window.

## What is covered

| File | What it checks |
| --- | --- |
| `screens.spec.js` | The workout screen (session notes, circuit timer, movement log, history), every settings section, the data sheet and the privacy policy open with no console errors, empty and with sample data |
| `persistence.spec.js` | A movement and a session note entered by hand are still there after a reload; sample data is unchanged after browsing and reloading; Undo removes only the movement |
| `backup.spec.js` | Backup, then restore on an empty app, brings everything back, and a second restore adds no duplicates |
| `timezone.spec.js` | A movement or note made at 8:30 PM Pacific on Nov 30 is dated Nov 30, not December 1 (UTC) |
| `dialogs.spec.js` | Dialogs in dark mode have a dimmed backdrop (at least 0.6 black, like light mode) |
| `layout.spec.js` | No screen is wider than the phone (390 px) |
| `fixes.spec.js` | The whole-app PIN lock, the 30-second wait after 5 wrong PINs (it survives a reopen), Undo for a deleted session note, Session Notes keeping the last 20, a damaged backup restoring only its good entries without breaking the app, a movement logged for yesterday landing on the local yesterday, Undo for a past entry deleted from history, and the back-up reminder after two weeks |
| `break-fix.spec.js` | Breaks found by attacking the app: damaged saved data no longer stops the app opening, wrong PINs typed without pressing Unlock (or before reopening the app) count towards the 5-try wait, the streak survives the nights the clocks change and an entry dated after today, two open copies of the web app don't wipe out each other's entries, and restore refuses a ZIP that unpacks far too big, works when a saved entry has no date, and leaves light mode alone |
| `report-bug.spec.js` | Report a bug (Settings > Data) sends only the words, the app name and its version; a report made offline waits on the phone and sends when back online; the privacy policy says what it sends. The bug intake is faked: nothing reaches bugs.victis.systems |
| `footer.spec.js` | The bottom of the main screen has a plain "Created by Victis Systems" link to https://victis.systems (no query string, no referrer) that opens a new tab and leaves the app where it was, with nothing covering it. The site is faked: nothing reaches victis.systems |
| `fonts.spec.js` | The text is drawn in Inter, loaded from the app's own `fonts/` folder (no Google font, no font from outside); the Report a bug sheet is in Inter too, and no request leaves the test server |

`app.js` holds the sample data and the small helpers for moving around the app.
`fixtures.js` holds the shared setup (network block, error collection, storage helpers).
The test server listens on port 4175 (Budget Life's tests use 4173), so both suites
can run on one machine at once. Set `TEST_PORT` to use another port.

## Two builds of the app

The tests run against `index.html` before and after the UI review fixes (pull request
"Workout Life: fixes from the UI review"). `app.js` sets `UI_FIXES` by looking for the
whole-app PIN lock in `index.html`, and the few helpers whose screens changed (Settings
sections, the minutes and notes boxes) follow it. Every known bug below is marked
`test.fail(!UI_FIXES, ...)`: an expected failure on the old build and a normal test on
the fixed one. With the fixes in, all of them pass. Once the fixes are merged, the
`UI_FIXES` checks and the old-build branches can be deleted.

## Known bugs

Tests that hit a bug nobody has fixed yet are marked `test.fail(...)` with a note
saying what is wrong. They count as passing while the bug is there. When a fix lands,
that test reports "passed unexpectedly" and the run goes red: delete its
`test.fail(...)` line (or its entry in the list at the top of the file) in the same
pull request as the fix.

Known bugs marked today (all fixed by the UI review pull request):

- **Restore drops strength detail** (`backup.spec.js`): `strength.csv` has Category,
  Machine, Left, Right and Note columns, but the ZIP import (the strength branch next
  to `loadAsync` in `index.html`) reads only date, exercise, sets, reps, weight and rest.
- **Restore drops the cardio sub-type** (`backup.spec.js`): `cardio.csv` has Sub-type,
  but the import never reads it.
- **Backup leaves out Workout Life's own movements** (`backup.spec.js`): the ZIP
  (search `VictisBackup_`) writes only entries of type `strength` or `cardio`, while the
  "Log today's movement" card saves `lift`, `walk`, `run` and so on.
- **Backup leaves out session notes** (`backup.spec.js`): `vs_workout_notes_general` is
  not in the ZIP.
- **Undo deletes more than the movement** (`persistence.spec.js`): it removes every
  entry dated today, strength sets and cardio sessions included.
- **Dark-mode backdrops are see-through** (`dialogs.spec.js`): the dark theme sets
  `overlay` to `var(--c-overlay)`, which points at itself.
- **Movement row is wider than the phone** (`layout.spec.js`): until today's movement is
  logged, the minutes box and Good/Okay/Tough row is about 6 px wider than 390 px.
- **The PIN does not lock the whole app** (`fixes.spec.js`).
