// Nothing on a screen should be wider than the phone, so the page never scrolls sideways.
const { test, expect } = require('./fixtures');
const { UI_FIXES, SAMPLE, start, tap, openSettings, openDataSheet } = require('./app');

async function sidewaysOverflow(page) {
  return page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    const wide = [];
    for (const el of document.querySelectorAll('#root *')) {
      const r = el.getBoundingClientRect();
      if (r.width && r.right > W + 2 && getComputedStyle(el).position !== 'fixed') wide.push(`${el.tagName.toLowerCase()} "${(el.innerText || el.placeholder || '').trim().slice(0, 40)}" right edge ${Math.round(r.right)}px`);
    }
    return { pageWidth: document.documentElement.scrollWidth, screenWidth: W, wide: wide.slice(0, 5) };
  });
}

const SCREENS = {
  'workout screen': async () => {},
  'workout history': async (page) => { await tap(page, /recent history/); },
  'settings': async (page) => { await openSettings(page); },
  'data sheet': async (page) => { await openDataSheet(page, 'export'); },
};

// Today's date in the test browser's time zone, so an entry can be "logged today".
const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
const LOGGED_TODAY = { id: 1793900000000, date: TODAY, type: 'lift', duration: '40', feel: 'Good' };

const DATASETS = {
  empty: {},
  'sample data': SAMPLE,
  'logged today': { ft_workouts: [LOGGED_TODAY] },
  'sample data, logged today': { ft_workouts: [...SAMPLE.ft_workouts, LOGGED_TODAY] },
};

for (const [label, data] of Object.entries(DATASETS)) {
  for (const [name, open] of Object.entries(SCREENS)) {
    test(`no sideways scroll on ${name} (${label})`, async ({ page }) => {
      // Found by this suite on 2026-11-24: until a movement is logged for today, the
      // "Log today's movement" card's row (minutes box + Good/Okay/Tough) is about
      // 6px wider than a 390px phone, so every screen scrolls sideways.
      test.fail(!UI_FIXES && !label.includes('logged today'), 'Known bug: the minutes box and Good/Okay/Tough row in "Log today\'s movement" overflows the phone width. Remove this line when the fix lands.');
      await start(page, data);
      await open(page);
      await page.waitForTimeout(300);
      const o = await sidewaysOverflow(page);
      expect(o.pageWidth, `page is ${o.pageWidth}px wide on a ${o.screenWidth}px screen: ${o.wide.join('; ')}`).toBeLessThanOrEqual(o.screenWidth);
      expect(o.wide, 'elements wider than the phone').toEqual([]);
    });
  }
}
