// After npm run build && npm run preview, run node tools/race-compat.mjs [origin] [chrome|msedge]
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const origin = process.argv[2] ?? 'http://localhost:4173/';
for (const fallback of (process.env.RENDER_TEST ? [process.env.RENDER_TEST === 'canvas'] : [true, false])) {
  const browser = await chromium.launch({
    ...(process.env.CHROME_BIN
      ? { executablePath: process.env.CHROME_BIN }
      : { channel: process.argv[3] ?? 'chrome' }),
    args: fallback ? ['--disable-webgl'] : [],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const cdp = await page.context().newCDPSession(page);
    await page.goto(origin);
    await page.click('.event-card.run');
    const venues = fallback ? ['우주', '벚꽃', '화산'] : ['낮', '야간', '겨울'];
    for (const [i, theme] of venues.entries()) {
      await page.getByText('초기화', { exact: true }).click();
      if (i !== 1) await page.getByText('멤버 전체 선택').click();
      if (i !== 2) {
        await page.fill(
          'textarea',
          Array.from({ length: i ? 5 : 10 }, (_, j) => '참가자' + (j + 1)).join(','),
        );
        await page.click('.guest-input button');
      }
      await page.getByRole('radio', { name: new RegExp(theme + '$') }).click();
      await page.click('.select-footer .primary');
      const canvas = page.locator('.race-screen canvas');
      await canvas.waitFor();
      await page.waitForFunction(
        () => parseFloat(document.querySelector('.race-clock')?.innerText.replace(/[^0-9.]/g, '')) > 1,
      );
      const cpu = await canvas.evaluate((c) => !!c.getContext('2d'));
      if (fallback) assert.ok(cpu);
      await page.locator('.result-table').waitFor({ timeout: 150000 });
      assert.equal(await page.locator('.result-table tbody tr').count(), [20, 5, 10][i]);
      assert.equal(await page.locator('.review-again').count(), 1);
      await page.getByText('멤버 다시 선택').click();
      await page.locator('.theme-btn').first().waitFor();
      assert.equal(await canvas.count(), 0);
      assert.deepEqual(errors, []);
      await cdp.send('HeapProfiler.collectGarbage');
      console.log(theme, cpu ? 'Canvas' : 'WebGL', (await cdp.send('Runtime.getHeapUsage')).usedSize);
    }
  } finally {
    await browser.close();
  }
}
