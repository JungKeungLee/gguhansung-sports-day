import type Phaser from 'phaser';
import type { MapId } from './maps';

export const arenas: Record<MapId, { light: string; glow: string; base: string }> = {
  basic:  { light: '#55eaff', glow: '#fd73c9', base: '#191c45' },
  maze:   { light: '#85ffd3', glow: '#4ebeff', base: '#0c303a' },
  rotor:  { light: '#ffac55', glow: '#ff5b56', base: '#372035' },
  portal: { light: '#bc95ff', glow: '#47daff', base: '#281951' },
  chaos:  { light: '#ffdc73', glow: '#ff549a', base: '#411937' },
};

type Brush = CanvasRenderingContext2D;

// Draw once at viewport resolution. Scrolling never allocates a full-height bitmap.
function paintField(c: Brush, id: MapId) {
  const { light, glow, base } = arenas[id];
  const bg = c.createRadialGradient(400, 340, 40, 400, 400, 550);
  bg.addColorStop(0, base);
  bg.addColorStop(1, '#070c21');
  c.fillStyle = bg;
  c.fillRect(0, 0, 800, 800);
  c.save();
  c.translate(400, 400);
  c.strokeStyle = light + '22';
  c.lineWidth = 1.5;
  if (id === 'basic') {
    // Sunset over the perspective grid
    const sun = c.createLinearGradient(0, -275, 0, 0);
    sun.addColorStop(0, '#ffa89142');
    sun.addColorStop(1, glow + '08');
    c.save();
    c.beginPath(); c.arc(0, -115, 145, 0, 2 * Math.PI); c.clip();
    c.fillStyle = sun;
    c.fillRect(-150, -270, 300, 140);
    for (let i = 0; i < 10; i++) c.fillRect(-150, -128 + i * 16, 300, 14 - i);
    c.restore();
    for (let i = -14; i <= 14; i++) {
      c.beginPath(); c.moveTo(i * 21, 12); c.lineTo(i * 108, 400); c.stroke();
    }
    c.fillStyle = light + '18';
    for (let i = 0; i < 12; i++) c.fillRect(-400, 12 + i * i * 3.2, 800, 1.5);
    for (const side of [-1, 1]) {
      c.save(); c.scale(side, 1);
      c.beginPath(); c.moveTo(0, 12);
      for (const [x, y] of [[80,-36],[116,-20],[229,-125],[280,-91],[360,-176],[400,12]]) c.lineTo(x,y);
      c.closePath(); c.fillStyle = '#101332'; c.fill(); c.stroke(); c.restore();
    }
  } else if (id === 'maze') {
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2);
      for (let j = 0; j < 6; j++) {
        const d = j * 48;
        c.beginPath(); c.moveTo(-400, -350 + d); c.lineTo(-310 + d, -350 + d);
        c.lineTo(-310 + d, -310 + d); c.lineTo(0, -310 + d); c.stroke();
        c.strokeRect(0, -315 + d, 10, 10);
      }
    }
  } else if (id === 'rotor' || id === 'portal') {
    const spiral = id === 'portal';
    for (let i = 0; i < 24; i++) {
      c.rotate(Math.PI / 12);
      c.beginPath(); c.moveTo(0, 70);
      if (spiral) c.bezierCurveTo(300, 0, 150, -400, -300, -490);
      else { c.lineTo(80, 270); c.lineTo(60, 400); c.lineTo(120, 520); }
      c.stroke();
    }
    for (const r of [64, 72, 172, 280, 288, 380]) {
      c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke();
    }
  } else {
    for (let i = 0; i < 18; i++) {
      c.rotate(0.088);
      const r = 46 + i * 24;
      c.strokeStyle = (i % 2 ? light : glow) + '25';
      c.strokeRect(-r, -r, r * 2, r * 2);
    }
  }
  c.restore();
  for (const side of [-1, 1]) {
    c.save();
    if (side < 0) { c.translate(800, 0); c.scale(-1, 1); }
    const wash = c.createLinearGradient(40, 0, 170, 0);
    wash.addColorStop(0, light + '25'); wash.addColorStop(1, light + '00');
    c.fillStyle = wash; c.fillRect(40, 0, 130, 800);
    c.restore();
  }
}

function paintRail(c: Brush, light: string, glow: string) {
  const steel = c.createLinearGradient(0, 0, 40, 0);
  for (const [i, color] of ['#070a1b','#4e5372','#161a31','#090d23','#313b60','#111526'].entries()) steel.addColorStop(i / 5, color);
  c.fillStyle = steel; c.fillRect(0, 0, 40, 800);
  c.shadowBlur = 9; c.shadowColor = light; c.fillStyle = light; c.fillRect(37, 0, 3, 800);
  for (let y = 0; y < 800; y += 160) {
    c.fillStyle = '#080b1d'; c.fillRect(10, y + 5, 20, 150);
    c.fillStyle = light; c.fillRect(18, y + 18, 4, 70);
    c.strokeStyle = glow; c.lineWidth = 3;
    for (let j = y + 104; j < y + 140; j += 13) {
      c.beginPath(); c.moveTo(13, j); c.lineTo(20, j + 6); c.lineTo(27, j); c.stroke();
    }
  }
}

export function drawArena(scene: Phaser.Scene, id: MapId, top: number, finish: number, gap: number) {
  const { light, glow } = arenas[id];
  const field = scene.textures.createCanvas('pb-field', 800, 800)!;
  if (scene.textures.exists('pb-art')) {
    const ctx = field.context;
    ctx.fillStyle = arenas[id].base;
    ctx.fillRect(0, 0, 800, 800);
    ctx.globalAlpha = 0.84;
    ctx.drawImage(scene.textures.get('pb-art').getSourceImage() as HTMLImageElement, 40, 0, 720, 800);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#06061938';
    ctx.fillRect(0, 0, 800, 800);
  } else {
    paintField(field.context, id);
  }
  field.refresh();
  scene.add.image(0, 0, field).setOrigin(0).setScrollFactor(0).setDepth(-5);
  const rail = scene.textures.createCanvas('pb-rail', 40, 800)!;
  paintRail(rail.context, light, glow);
  rail.refresh();
  for (const x of [20, 780]) {
    scene.add.image(x, 400, rail).setFlipX(x > 400).setScrollFactor(0).setDepth(0.5);
  }
  const g = scene.add.graphics().setDepth(-2);
  const banner = (y: number, title: string, tint: number) => {
    g.fillStyle(0x090d23, 0.95).fillRoundedRect(298, y - 17, 204, 34, 16);
    g.lineStyle(2, tint).strokeRoundedRect(298, y - 17, 204, 34, 16);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const x = 400 + side * (118 + i * 26);
        g.lineStyle(5, tint, 1 - i * 0.13).lineBetween(x, y - 9, x - side * 9, y + 9);
      }
    }
    scene.add.text(400, y, title, { fontFamily: 'Arial, sans-serif', fontStyle: 'bold', fontSize: '20px', color: '#fff' })
      .setOrigin(0.5).setDepth(-1);
  };
  banner(top + 21, 'S T A R T', parseInt(light.slice(1), 16));
  banner(finish + 124, 'F I N I S H', 0xffd474);
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 2; j++) {
      g.fillStyle((i + j) % 2 ? 0x111125 : 0xffffff).fillRect(400 - gap / 2 + i * gap / 6, finish + (j - 1) * 8, gap / 6, 8);
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = 400 + side * (gap / 2 + 16 + i * 18);
      g.fillStyle(0xffd474, 1 - i * 0.23).fillTriangle(x, finish, x + side * 11, finish - 10, x + side * 11, finish + 10);
    }
  }
}
