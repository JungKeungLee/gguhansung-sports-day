import type Phaser from 'phaser';
import type { TrickHit } from '../game/kkuro';

export type Mischief = { effect: TrickHit; start: number; dx: number };
export function drawMischief(
  m: Mischief,
  age: number,
  r: number,
  d: number,
  body: Phaser.GameObjects.Container,
  g: Phaser.GameObjects.Graphics,
) {
  const p = Math.min(1, age / 1.05);
  const arc = Math.sin(Math.PI * p),
    alpha = Math.min(1, (1 - p) * 4);
  const stroke = Math.max(1.5, r * 0.1);
  switch (m.effect) {
    case 'slow':
      body.y -= Math.abs(Math.sin(p * 11)) * arc * r * 0.48;
      g.lineStyle(stroke, 0xffdf78, alpha);
      for (const side of [-1, 1]) {
        g.beginPath()
          .moveTo(0, r * 0.88)
          .lineTo(side * r * 0.64, r * 0.65)
          .lineTo(side * r * 0.82, r)
          .lineTo(side * r * (1 + 1.2 * p), r * 0.64)
          .strokePath();
        for (let i = 1; i < 4; i++)
          g.fillStyle(0xb5703c, alpha).fillRect(
            side * r * (i * 0.5 + p),
            r * (0.8 - arc * i * 0.4),
            stroke * 2,
            stroke * 2,
          );
      }
      break;
    case 'lift':
      body.y -= r * 0.92 * arc;
      body.setScale(1 - 0.42 * arc);
      g.fillStyle(0x53ffdf, 0.42 * alpha).fillTriangle(0, -1.65 * r, -r, r, r, r);
      g.fillStyle(0x28487c, alpha).fillEllipse(0, -1.47 * r, 2 * r, 0.53 * r);
      g.lineStyle(stroke, 0x8affff, alpha);
      for (let i = 0; i < 3; i++) {
        const t = (i / 3 + p * 1.7) % 1;
        g.strokeEllipse(0, r * (0.85 - 2.25 * t), r * (2 - t), r * 0.34);
      }
      break;
    case 'pull':
      body.setScale(1 - 0.56 * arc).setRotation(d * 2 * Math.PI * p);
      g.fillStyle(0x180738, 0.92 * alpha).fillCircle(0, 0, 1.2 * r);
      for (let i = 0; i < 3; i++)
        g.lineStyle(stroke, i === 1 ? 0xff99ff : 0x926aff, alpha)
          .beginPath()
          .arc(0, 0, r * (1.45 - 0.24 * i), p * 9 + i * 2, p * 9 + i * 2 + 3.9)
          .strokePath();
      break;
    case 'freeze':
      g.lineStyle(stroke, 0xffed92, alpha).strokeCircle(0, 0, r * 1.32);
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        g.fillStyle(0xffffff, alpha).fillCircle(Math.cos(a) * r * 1.32, Math.sin(a) * r * 1.32, stroke);
      }
      break;
    case 'exchange':
      body.setScale(Math.max(0.1, 1 - arc), 1);
      for (const side of [-1, 1]) {
        const x = side * r * (1.4 - arc);
        g.lineStyle(stroke * 1.6, side === 1 ? 0xff68f1 : 0x63ffff, alpha).strokeEllipse(
          x,
          0,
          r * 0.66,
          r * 2.6,
        );
      }
      break;
    case 'push':
      body.rotation = -0.58 * d * arc;
      for (let i = 0; i < 7; i++) {
        const x = d * r * (1.6 - 3 * p + i * 0.23);
        const y = r * (0.68 - Math.sin(i * 0.45) * arc * 1.45);
        g.fillStyle(0x26beff, 0.82 * alpha).fillCircle(x, y, r * 0.55);
        g.fillStyle(0xe1ffff, alpha).fillCircle(x, y - r * 0.38, r * 0.18);
      }
      break;
    case 'blocked':
      g.lineStyle(stroke, 0x84fff8, alpha).strokeCircle(0, 0, r * (1.25 + 0.26 * arc));
  }
}
