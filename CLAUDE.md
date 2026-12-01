# Workout Life

Workout Life is an Android-only app from Victis. It is completely free, has no tracking of any kind, and keeps all data on the device.

It is built from Victis Life's code and shows only the Workout tab (`window.VICTIS_LIFE_TAB=2` in `index.html`). Code that only Life's other tabs used has been removed, so the file holds just what this tab needs.

## Rules

- **Android only.** Do not add iOS, desktop, or other platform targets.
- **Web version.** The same files are also hosted at https://workout-life.victis.systems/ so Derek can open and install the app from his phone's browser: "I use the apps through website of PWA." `wrangler.toml`, `scripts/build-site.mjs` and `.github/workflows/deploy-web.yml` put it live from main. It's the same app, not another platform target, and hosting it adds no network call to the app.
- **No analytics, ads SDKs, or tracking libraries** without the owner's explicit approval.
- **All data stays on the device.** Do not add accounts, cloud sync, remote storage, or any feature that sends user data off the device.
- **Secrets never go in the repo.** That includes signing keystores (`.jks`, `.keystore`), key passwords, `local.properties`, `.env` files, and API keys. Check staged files before every commit.
- **Built for F-Droid.** Every Victis app follows the F-Droid standard in `.github/fdroid/F-DROID.md` (master copy in the victis-systems repo). The "F-Droid check" on every pull request enforces it: keep it green.

## Existing network calls

None. Do not add any without the owner's explicit approval.

- The backup zip tool ships with the app as `jszip.min.js` (JSZip 3.10.2, MIT), so backup and restore work offline and download nothing.

## Removed code

Firebase sign-in, cloud sync, cloud account delete, Remote Config, the coach's Firebase server call, and the mailing-list signup were removed from `index.html`. Do not add them back. The coach, food, budget and nutrition code that the Workout tab never used has also been removed.
