import type Phaser from 'phaser';
import type { StadiumTheme } from '../game/images';

type Graphics = Phaser.GameObjects.Graphics;
const tau = Math.PI * 2;
export function drawDisaster(
  g: Graphics,
  theme: StadiumTheme,
  t: number,
  targets: { x: number; y: number }[],
  h: number,
  reduced: boolean,
) {
  g.clear();
  const a = Math.min(1, t * 6, (1.5 - t) * 4);
  g.setAlpha(Math.max(0, a));
  if (!reduced) {
    if (theme === 'night') {
      g.fillStyle(0x030826, 0.56).fillRect(0, 0, 1500, 740);
      for (const { x, y } of targets) {
        const origin = x + 180 * Math.cos(t * 3);
        g.fillStyle(0xfffaca, 0.18).fillTriangle(origin, 0, x - 80, y, x + 80, y);
        g.fillStyle(0xfffaa1, 0.32).fillEllipse(x, y, 160, h);
      }
    } else if (theme === 'day') {
      const x = 1630 - 1230 * t,
        y = 625 - 370 * Math.abs(Math.sin(t * 6));
      for (let j = 1; j <= 5; j++) g.fillStyle(0xffdb75, 0.13).fillCircle(x + j * 25, y, 82 - j * 9);
      g.fillStyle(0x121b36).fillCircle(x, y, 88).fillStyle(0xfff7dc).fillCircle(x, y, 83);
      for (let i = -1; i < 5; i++) {
        const angle = (i * tau) / 5 - t * 9;
        const cx = x + (i < 0 ? 0 : 69 * Math.cos(angle)),
          cy = y + (i < 0 ? 0 : 69 * Math.sin(angle));
        g.fillStyle(0x162143).beginPath();
        for (let j = 0; j < 5; j++) {
          const b = (j * tau) / 5 - t * 9,
            r = i < 0 ? 32 : 17;
          const px = cx + r * Math.cos(b),
            py = cy + r * Math.sin(b);
          if (!j) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.closePath().fillPath();
        if (i >= 0) g.lineStyle(3, 0x162143).lineBetween(cx, cy, x, y);
      }
      g.fillStyle(0xffffff, 0.52).fillEllipse(x - 32, y - 42, 43, 21);
    } else if (theme === 'winter' || theme === 'blossom') {
      const ice = theme === 'winter';
      for (let i = 0; i < 100; i++) {
        const x = 1650 - ((i * 113 + 1100 * t) % 1800),
          y = (i * 197 + t * 225 + 90 * Math.sin(i + t * 5) + 100) % 760;
        if (ice) {
          g.fillStyle(0xffffff, 0.8).fillCircle(x, y, 2 + (i % 6));
          g.lineStyle(2, 0xc2ffff, 0.45).lineBetween(x, y, x + 55, y - 15);
        } else {
          g.fillStyle(i % 2 ? 0xffc4e3 : 0xff679f, 0.88).fillEllipse(
            x,
            y,
            7 + 17 * Math.abs(Math.sin(i + t * 7)),
            11,
          );
          g.fillStyle(0xffffff, 0.7).fillEllipse(x - 3, y - 2, 7, 4);
        }
      }
      if (ice)
        for (let j = 0; j < 18; j++) {
          const x = 1640 - 1250 * t + j * 32,
            y = 698 - j * 29;
          g.fillStyle(0xa3eeff, 0.4)
            .fillCircle(x, y, 75)
            .fillStyle(0xffffff, 0.54)
            .fillCircle(x + 15, y - 12, 54);
        }
    } else {
      const lava = theme === 'volcano';
      for (const { x, y } of targets) {
        const p = Math.min(1, t * 2.6);
        if (!lava && p < 1) {
          const mx = x + 460 * (1 - p),
            my = y - 580 * (1 - p);
          g.fillStyle(0x96eaff, 0.6).fillTriangle(
            mx - 28,
            my - 19,
            mx + 28,
            my + 19,
            mx + 180,
            my - 230,
          );
          g.fillStyle(0xffbe70)
            .fillCircle(mx, my, 34)
            .fillStyle(0x492c57)
            .fillCircle(mx - 3, my + 3, 25);
        }
        if (lava || p === 1) {
          const age = lava ? t : t - 1 / 2.6;
          g.lineStyle(4, 0xffcc80, 0.8).strokeEllipse(x, y, 50 + 180 * age, h * 0.9);
          for (let i = 0; i < 26; i++) {
            const s = (age * 1.5 + i * 0.083) % 1,
              dx = Math.cos(i * 8) * 120 * s,
              dy = 4 * s * (1 - s) * (lava ? 180 : 92);
            g.fillStyle(i % 2 ? 0xff5e22 : 0xffd969, 0.85).fillCircle(x + dx, y - dy, (1 - s) * 11);
          }
        }
      }
    }
  }
  for (const { x, y } of targets) {
    if (theme === 'winter') g.fillStyle(0x80ebff, 0.8).fillEllipse(x - 45, y + 6, 165, h * 0.48);
    g.lineStyle(4, 0x42254c).strokeEllipse(x, y, 98, h * 0.65);
    g.lineStyle(2, 0xffda65).strokeEllipse(x, y, 98, h * 0.65);
    g.fillStyle(0xffdf77).fillTriangle(x + 45, y - 7, x + 60, y - 7, x + 52, y + 4);
  }
}
