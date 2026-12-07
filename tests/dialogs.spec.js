// In dark mode, a dialog's backdrop must dim the screen behind it (at least as much
// as the light theme does), so the screen behind does not show through and make the dialog hard to read.
const { test, expect, seedStorage, openApp, fullScreenOverlays, alphaOf } = require('./fixtures');
const { UI_FIXES, SAMPLE, RAW, start, openSettings, openDataSheet } = require('./app');

const DIALOGS = {
  'settings': async (page) => { await start(page, SAMPLE); await openSettings(page); },
  'backup and restore': async (page) => { await start(page, SAMPLE); await openDataSheet(page, 'export'); },
  'privacy policy': async (page) => {
    await start(page, SAMPLE);
    await openSettings(page);
    await page.getByRole('button', { name: '💾 Data' }).click();
    await page.getByRole('button', { name: 'Privacy Policy' }).click();
    await page.getByText('What We Collect').waitFor();
  },
  // Opens by itself the first time workouts exist.
  'badge earned': async (page) => {
    await seedStorage(page, SAMPLE, RAW);
    await openApp(page);
    await page.getByText('BADGE EARNED').waitFor();
  },
};

// Dialogs whose backdrop is see-through today. Each one flips to an unexpected
// pass when it is fixed; remove it from this list then.
// The dark theme (const DARK in index.html) sets overlay to "var(--c-overlay)",
// which points at itself, so every backdrop drawn with var(--c-overlay) is invisible.
const SEE_THROUGH = 'Known bug: the dark theme sets --c-overlay to var(--c-overlay) (itself), so the backdrop is transparent. Remove this entry when the fix lands.';
const KNOWN_SEE_THROUGH = { 'settings': SEE_THROUGH, 'backup and restore': SEE_THROUGH, 'privacy policy': SEE_THROUGH, 'badge earned': SEE_THROUGH };

// The backdrop must dim the screen behind it at least as much as the light
// theme's own overlay (rgba(0,0,0,0.6)), so the dialog reads clearly. The bug
// this guards against is a backdrop with no dimming at all (alpha 0).
const MIN_BACKDROP_ALPHA = 0.6;

for (const [name, open] of Object.entries(DIALOGS)) {
  test(`${name} dialog has a dimmed backdrop in dark mode`, async ({ page }) => {
    if (!UI_FIXES && KNOWN_SEE_THROUGH[name]) test.fail(true, KNOWN_SEE_THROUGH[name]);
    await open(page);
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).not.toBe('light');
    await page.waitForTimeout(300);
    const overlays = await fullScreenOverlays(page);
    expect(overlays.length, 'no full-screen layer found behind the dialog').toBeGreaterThan(0);
    const most = Math.max(...overlays.map((o) => alphaOf(o.background) * Number(o.opacity)));
    expect(most, `backdrop colors: ${overlays.map((o) => o.background).join(', ')}`).toBeGreaterThanOrEqual(MIN_BACKDROP_ALPHA);
  });
}
