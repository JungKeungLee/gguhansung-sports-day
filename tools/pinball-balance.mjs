// CHROME_PATH=/path/to/chrome node tools/pinball-balance.mjs [seeds] [balls]
import { createServer } from 'vite';
import { chromium } from 'playwright-core';

const runs = Number(process.argv[2] ?? 3);
const count = Number(process.argv[3] ?? 12);
if (!Number.isInteger(runs) || runs < 1 || !Number.isInteger(count) || count < 2 || count > 1500) {
  throw new Error('Expected a positive seed count and 2–1500 balls');
}
const server = await createServer({ plugins: [{
  name: 'pinball-simulation',
  resolveId(id) { if (id === '/pinball-qa.js') return id; },
  load(id) { if (id === '/pinball-qa.js') return "export { default } from 'phaser'"; },
}], server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--disable-webgl'] });
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.on('pageerror', e => { console.error(e); process.exitCode = 1; });
  await page.goto(server.resolvedUrls.local[0]);
  const maps = await page.evaluate(async () => (await import('/src/pinball/maps.ts')).PINBALL_MAPS.map(m => m.id));
  for (const [index, map] of maps.entries()) {
    for (let attempt = 1; attempt <= runs; attempt++) {
      const seed = index * runs + attempt;
      const result = await page.evaluate(async ({ map, seed, count }) => {
        const { PinballScene } = await import('/src/pinball/PinballScene.ts');
        const { parseEntries } = await import('/src/pinball/entries.ts');
        const { default: Phaser } = await import('/pinball-qa.js');
        const scene = new PinballScene(parseEntries('테스트*' + count).balls, seed, {
          onFinish() {}, onTick() {}, onAllFinished() {},
        }, 'first', map);
        const ready = new Promise((resolve, reject) => {
          const create = scene.create.bind(scene);
          scene.create = () => { try { create(); resolve(); } catch (error) { reject(error); } };
        });
        const game = new Phaser.Game({
          type: Phaser.CANVAS, width: 800, height: 800, audio: { noAudio: true }, banner: false,
          physics: { default: 'matter', matter: { gravity: { x: 0, y: 1 }, enableSleeping: true, runner: { isFixed: true, delta: 1000 / 60 } } },
          scene: [scene],
        });
        await ready;
        try {
          scene.startRace();
          const maxSteps = 60 * (120 + count);
          for (let i = 0; i < maxSteps && scene.running; i++) scene.simStep();
          const rows = scene.getRecords().filter(b => b.finishOrder !== null).sort((a,b) => a.finishOrder - b.finishOrder);
          const valid = rows.length === count && rows.every((r,i) => r.finishOrder === i + 1 && Number.isFinite(r.finishTime));
          return { map, seed, valid, finished: rows.length, first: rows[0]?.finishTime?.toFixed(2),
            last: rows.at(-1)?.finishTime?.toFixed(2), unstuck: scene.unstuck, winner: rows[0]?.id, tail: rows.at(-1)?.id, gates: scene.gate.stats.events.length };
        } finally {
          game.destroy(true);
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        }
      }, { map, seed, count });
      console.log(JSON.stringify(result));
      if (!result.valid) process.exitCode = 1;
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
