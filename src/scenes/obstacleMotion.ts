import type Phaser from 'phaser';
import type { ObstacleType } from '../game/types';

export const impacts = {
  banana: ['미끌!', '#ffe86a', 1.1],
  pit: ['쑥!', '#ffbd8a', 1.8],
  rock: ['쿵!', '#ffb383', 0.7],
  gust: ['휘잉!', '#7ffaff', 0.75],
  zone: ['끈적!', '#efa1ff', 0.95],
  ice: ['꽁꽁!', '#8aefff', 1.8],
  bolt: ['찌릿!', '#fff45e', 0.7],
  glove: ['퍽!', '#ff897b', 0.58],
} as const satisfies Record<ObstacleType, readonly [string, string, number]>;

export interface Impact {
  kind: ObstacleType;
  start: number;
  direction: number;
}

type Sprite = Phaser.GameObjects.Image;
type Body = Phaser.GameObjects.Container;

// The shell is reused for every contact in this lane. The name and shadow stay
// anchored to the actual runner, even during the knockback arc.
export function animateImpact(
  hit: Impact,
  time: number,
  body: Body,
  shell: Sprite,
  g: Phaser.GameObjects.Graphics,
  r: number,
  dense: boolean,
) {
  const { kind, direction: d } = hit;
  const p = Math.min(1, Math.max(0, (time - hit.start) / impacts[kind][2]));
  const arc = Math.sin(Math.PI * p);
  const jump = 4 * p * (1 - p);
  const reach = dense ? 0.73 : 1;
  function sprite(key: string, x: number, y: number, size: number, opacity = 1) {
    if (!shell.scene.textures.exists(key)) return;
    if (shell.texture.key !== key) shell.setTexture(key);
    shell
      .setVisible(true)
      .setFlipX(d < 0)
      .setPosition(x * r, y * r)
      .setDisplaySize(size * r, size * r)
      .setAlpha(opacity);
  }
  function shards(color: number, progress: number) {
    if (progress <= 0 || progress >= 1) return;
    const n = dense ? 5 : 9;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.25) * Math.PI * 2) / n;
      const x = Math.cos(a) * r * (0.6 + progress * 1.7);
      const y = (Math.sin(a) * 1.3 * progress + progress * progress - 0.5) * r * reach;
      const s = r * 0.26 * (1 - progress);
      g.fillStyle(color, 1 - progress).fillTriangle(x - s, y + s, x + s, y, x, y - s * 1.6);
    }
  }
  switch (kind) {
    case 'banana': {
      const spin = Math.min(1, p / 0.62);
      const slip = Math.sin(Math.PI * Math.max(0, (p - 0.52) / 0.48));
      body.rotation = d * (Math.PI * 2 * spin - 0.98 * slip);
      body.y = r * (0.46 * slip - 0.45 * Math.sin(spin * Math.PI)) * reach;
      shards(0xffdf43, p * 1.8);
      break;
    }
    case 'pit': {
      const depth = Math.min(1, p * 4, (1 - p) * 2.3);
      g.fillStyle(0x170f28, 0.9).fillEllipse(0, 0.7 * r, 2.7 * r * depth, 0.85 * r);
      body.setScale(1 - 0.52 * depth, 1 - 0.84 * depth).setY(0.66 * r * depth);
      body.rotation = d * 0.22 * Math.sin(p * 18) * arc;
      shards(0xd08a5a, p * 2.2);
      break;
    }
    case 'rock': {
      const fall = Math.min(1, p / 0.25);
      const crush = Math.min(1, Math.max(0, (p - 0.15) * 9), (1 - p) * 2);
      body.setScale(1 + 0.32 * crush, 1 - 0.64 * crush).setY(0.6 * r * crush);
      sprite('ob_rock', 0, -0.32 - (1 - fall * fall) * 1.65 * reach, 2.05, Math.min(1, (1 - p) * 2.7));
      shards(0xffc681, (p - 0.22) * 1.7);
      break;
    }
    case 'gust':
      body.setY(-r * jump * reach).setRotation(d * p * Math.PI * 2);
      sprite('ob_gust', 0, 0, 3.2, 0.6 * arc);
      for (let i = 0; i < 3; i++)
        g.lineStyle(2, 0xafffff, arc).strokeEllipse(
          0,
          r * (0.7 - i * 0.59),
          r * (1.6 + i * 0.5),
          r * 0.55,
        );
      break;
    case 'zone':
      sprite('ob_zone', 0, 0.62, 2.05, 0.96 * arc);
      body.setScale(1 + 0.1 * arc, 1 - 0.18 * arc).setY(0.19 * r * arc);
      for (let i = 0; i < 4; i++) {
        const x = -d * r * (0.2 + i * 0.47);
        g.fillStyle(0xe6a3ff, arc).fillCircle(
          x,
          r * (0.74 + 0.18 * Math.sin(16 * p + i)),
          r * (0.21 - 0.036 * i),
        );
      }
      break;
    case 'ice':
      body.y = 0;
      body.rotation = 0.05 * Math.sin(31 * p) * arc;
      sprite('ob_ice', 0, -0.12, 2.8, 0.68 * Math.min(1, (1 - p) * 6));
      shards(0x9ffbff, (p - 0.7) / 0.3);
      break;
    case 'bolt':
      body.x = r * 0.14 * Math.sin(42 * p) * arc;
      body.rotation = 0.19 * Math.sin(32 * p) * arc;
      for (const sign of [-1, 1]) {
        const x = sign * r;
        g.lineStyle(Math.max(2, r * 0.1), 0xfff95a, arc)
          .beginPath()
          .moveTo(x, -r)
          .lineTo(x * 1.44, -0.22 * r)
          .lineTo(x, 0.04 * r)
          .lineTo(x * 1.38, 0.83 * r)
          .strokePath();
      }
      shards(0xfff289, p);
      break;
    case 'glove':
      body.setRotation(-d * 0.96 * arc).setY(-jump * r * 0.78 * reach);
      sprite('ob_burst', d * 0.77, 0, 2.45, Math.max(0, 1 - p * 2));
      shards(0xffb339, p);
      break;
  }
}
