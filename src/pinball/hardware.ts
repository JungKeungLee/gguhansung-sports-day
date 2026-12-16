import type Phaser from 'phaser';

type Ink = Phaser.GameObjects.Graphics;

// Static hardware is baked into the existing pin layers.
export function stud(g: Ink, x: number, y: number, r: number, bumper = false) {
  g.fillStyle(0x070e25).fillCircle(x, y, r)
    .lineStyle(1.5, bumper ? 0xffc485 : 0x9ec9ec).strokeCircle(x, y, r)
    .fillStyle(bumper ? 0xc23452 : 0x456a92).fillCircle(x, y - 0.5, r * 0.78)
    .fillStyle(bumper ? 0xff8054 : 0x91bddb).fillCircle(x, y - r * 0.24, r * 0.54)
    .fillStyle(0xffffff, 0.86).fillCircle(x - r * 0.22, y - r * 0.45, r * 0.21);
  if (bumper) {
    g.lineStyle(2, 0xffec9a).strokeCircle(x, y, r * 0.73);
    g.fillStyle(0xfff6bd).fillTriangle(x - 6, y + 1, x + 3, y - 10, x + 1, y + 1)
      .fillTriangle(x - 1, y - 1, x + 6, y - 1, x - 3, y + 10);
  }
}

export function blade(g: Ink, len: number, thick: number, finish = false) {
  const x = finish ? 0 : -len / 2;
  const y = -thick / 2;
  const light = finish ? 0xffd45e : 0x64ffef;
  g.fillStyle(0x11182e).fillRect(x, y, len, thick)
    .lineStyle(1.5, light).strokeRect(x, y, len, thick)
    .fillStyle(finish ? 0xad4c29 : 0x127687).fillRect(x + 2, y + 2, len - 4, thick - 4)
    .fillStyle(light).fillRect(x + 2, y + 2, len - 4, 2)
    .fillStyle(0xffffff, 0.8).fillRect(x + len - 6, y + 1, 4, thick - 2);
  if (!finish) g.fillRect(x + 2, y + 1, 4, thick - 2);
  for (const side of finish ? [1] : [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const tip = side * ((finish ? len : len / 2) - 12 - i * 9);
      g.lineStyle(2, light, 1 - i * 0.22)
        .lineBetween(tip - side * 4, y + 3, tip, 0)
        .lineBetween(tip, 0, tip - side * 4, -y - 3);
    }
  }
}

export function hub(g: Ink, r: number, finish = false) {
  const tint = finish ? 0xffd45e : 0x64ffef;
  g.fillStyle(0x0c1730).fillCircle(0, 0, r)
    .lineStyle(2, tint).strokeCircle(0, 0, r)
    .fillStyle(tint).fillCircle(0, 0, r * 0.55)
    .fillStyle(0xffffff).fillCircle(-2, -2, 2);
}

export function portalRing(scene: Phaser.Scene, x: number, y: number, r: number, color: number, entry: boolean, animate: boolean) {
  const g = scene.add.graphics().setPosition(x, y).setDepth(1);
  g.fillStyle(color, 0.14).fillCircle(0, 0, r + 9)
    .fillStyle(0x090623, entry ? 0.94 : 0.5).fillCircle(0, 0, r)
    .lineStyle(3, color).strokeCircle(0, 0, r)
    .lineStyle(1, 0xffffff, 0.7).strokeCircle(0, 0, r + 3);
  for (let i = 0; i < 3; i++) {
    const angle = i * Math.PI * 2 / 3;
    g.lineStyle(3, color).beginPath().arc(0, 0, r + 7, angle, angle + 1.2).strokePath();
    for (let j = 0; j < 16; j++) {
      const a = angle + j * 0.14;
      const d = entry ? r - 3 - j : 4 + j;
      g.fillStyle(color, 0.2 + j / 21).fillCircle(Math.cos(a) * d, Math.sin(a) * d, 1 + j / 14);
    }
  }
  if (animate) scene.tweens.add({ targets: g, angle: entry ? 360 : -360, duration: 2600, repeat: -1 });
  scene.add.text(x, y - r - 17, entry ? 'IN' : 'OUT', {
    fontFamily: 'Arial, sans-serif', fontStyle: 'bold', fontSize: '14px', color: '#ffffff', stroke: '#120925', strokeThickness: 4,
  }).setOrigin(0.5).setDepth(1);
}
