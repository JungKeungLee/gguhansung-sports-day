import { recordFinish } from '../game/highlight';
import { drawDisaster } from './disasterFx';
import { hazard } from '../game/sim/disaster';
import { drawMischief, type Mischief } from './kkuroMotion';
import type { TrickHit } from '../game/kkuro';
import { impacts, animateImpact, type Impact } from './obstacleMotion';
import { crossingProgress, isSprint, SLOW_MS, SLOW_RATE, type FinishPhoto } from '../game/finish';
// 경기 렌더링 (Phaser). 시뮬레이션(Race)은 고정 간격으로 진행하고 화면은 보간만 담당
import { bakeStride, FRAME, READY, REST, nextPhase } from './stride';
import { frameRace, laneOffset } from './framing';
import { atlas, signature, canPlayEffect } from '../game/signatures';
import { renderCast, type Cast } from './signatureFx';
import Phaser from 'phaser';
import type { Race } from '../game/sim/race';
import {
  EFFECT_IMAGES, type EffectName, GATE_IMAGES, OBSTACLE_IMAGES, finishKind, isFlipped, POSES, type Pose, venues, STADIUM, type StadiumTheme, assetUrl, imageUrl,
} from '../game/images';
import type { CharId, Obstacle, PublicRunner, RaceEvent } from '../game/types';

export const VIEW_W = 1500;
export const VIEW_H = 740;
const PXM = 36;               // 1m 당 픽셀
const START_X = 150;
const TRACK_Y = 184;
const TRACK_AREA = 514;
const MAX_FX = 28;            // 동시에 표시되는 이벤트 이펙트 상한 (화면 가림 방지)

/** 배경 이미지 트랙 색과 어울리는 레인 색 */
const TRACK_THEME: Record<StadiumTheme, { base: number; alt: number; edge: number; line: number; sky: string; apron:number; accent:number }> = {
  day: { base: 0xdd7466, alt: 0xd56b5c, edge: 0xc96151, line: 0xffffff, sky: '#8fd3ff', apron:0x218966, accent:0x3687db },
  night: { base: 0x8a161a, alt: 0x7d1115, edge: 0x5e0b0e, line: 0xf7c9c9, sky: '#1a080b', apron:0x103950, accent:0x3687db },
  blossom: {base:0xc65e87, alt:0xb9537e, edge:0x8c375d, line:0xffedf5, sky:'#ffdbea', apron:0x437f73, accent:0xffa5cf},
  winter: {base:0x428bbd, alt:0x387eaf, edge:0x235680, line:0xebffff, sky:'#bcefff', apron:0x92cce0, accent:0xa1f7ff},
  volcano: {base:0x773e43, alt:0x68353d, edge:0xd95623, line:0xffc082, sky:'#ef7743', apron:0x392337, accent:0xff5b25},
  space: {base:0x433477, alt:0x372b68, edge:0x8262e8, line:0x9eeaff, sky:'#171249', apron:0x13193c, accent:0x65eeff},
};
export interface SceneHooks {
  onCountdown(n: number): void;
  onEvents(events: RaceEvent[]): void;
  onSnapshot(pub: PublicRunner[], t: number, finishLine: number): void;
  onDone(photo: FinishPhoto | null): void;
  onSlow(active:boolean): void;
  getSpeed(): number;
}

interface RunnerView {
  ghost: Phaser.GameObjects.Image | null;
  impact?: Impact;
  mischief?: Mischief;
  shell: Phaser.GameObjects.Image;
  root: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Container;
  legs: Phaser.GameObjects.Graphics;
  fx: Phaser.GameObjects.Graphics;
  name: Phaser.GameObjects.Text;
  badge: Phaser.GameObjects.Text;
  color: number;
  phase: number;
  sheet: string | null;
  shadow: Phaser.GameObjects.Ellipse;
  finishAt: number | null;
  extra: number;              // 완주 후 관성 이동 (시각 전용)
  cast: Cast;
  img: Phaser.GameObjects.Image | null;   // 실제 이미지 (없으면 임시 캐릭터)
  pose: Pose;
  tempPose: Pose | null;
  tempUntil: number;
  lines: Phaser.GameObjects.Image | null;   // 속도선 (가속 중)
  shield: Phaser.GameObjects.Image | null;  // 보호막 (면역 중)
  dizzy: Phaser.GameObjects.Image | null;   // 혼란
}

const hex = (c: string) => Phaser.Display.Color.HexStringToColor(c).color;
const xOf = (m: number) => START_X + m * PXM;
const texKey = (id: CharId, pose: Pose) => `char_${id}_${pose}`;

export class RaceScene extends Phaser.Scene {
  private race: Race;
  private hooks: SceneHooks;
  private laneH = 0;
  private trackTop = 0;
  private views: RunnerView[] = [];
  private laneRunners: Race['runners'] = [];
  private obViews = new Map<number, Phaser.GameObjects.Container>();
  private finishVis!: Phaser.GameObjects.Container;
  private finishVisM = 0;
  private startGateView: Phaser.GameObjects.Image | Phaser.GameObjects.Text | null = null;
  private trapG!: Phaser.GameObjects.Graphics;
  private edgeG!: Phaser.GameObjects.Graphics;
  private edgeTexts: Phaser.GameObjects.Text[] = [];
  private phaseState: 'countdown' | 'running' | 'ending' | 'done' = 'countdown';
  private cdMs = 3000;
  private lastCount = 4;
  private acc = 0;
  private evCursor = 0;
  private snapTimer = 0;
  private endTimer = 0;
  private snapshotStep = -1;
  private snapshot: PublicRunner[] = [];
  private bodyR = 20;
  private riskFx?: Phaser.GameObjects.Graphics;
  private theme: StadiumTheme;
  private standsTile: Phaser.GameObjects.TileSprite | null = null;
  private crowdLights: Phaser.GameObjects.Graphics[] = [];
  private lastImpact = -Infinity;
  private activeFx = 0;
  private photo: FinishPhoto | null = null;
  private slowMs = 0;
  private sprint = false;
  private slow = false;
  private gateMove?: Phaser.Tweens.Tween;
  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(race: Race, hooks: SceneHooks, theme: StadiumTheme = 'day') {
    super('race');
    this.race = race;
    this.hooks = hooks;
    this.theme = theme;
  }

  preload(): void {
    // 이미지가 없거나 로드 실패해도 임시 캐릭터로 계속 진행
    this.load.on('loaderror', () => undefined);
    for (const r of this.race.runners) {
      this.laneRunners[r.lane]=r;
      if (!r.def.id.startsWith('guest')) {
        this.load.image('ready_'+r.def.id, assetUrl('ceremony/'+r.def.id+'-ready.webp'));
        this.load.spritesheet('sprint_'+r.def.id, assetUrl('strides/'+r.def.id+'.webp'), {frameWidth:160,frameHeight:160});
      }
      for (const pose of POSES) {
        const url = imageUrl(r.def.id, pose);
        if (url) this.load.image(texKey(r.def.id, pose), url);
      }
    }
    this.load.spritesheet('signatures', assetUrl(atlas), { frameWidth:128, frameHeight:128 });
    this.load.image('ob_burst',assetUrl('obstacles/obstacle_burst.webp'));
    this.load.image('bg', assetUrl(STADIUM[this.theme]));
    this.load.image('gate_start', assetUrl(GATE_IMAGES.start));
    this.load.image('gate_finish', assetUrl(GATE_IMAGES.finish));
    for (const [k, path] of Object.entries(OBSTACLE_IMAGES)) this.load.image(`ob_${k}`, assetUrl(path));
    for (const k of ['speedlines','shield','confusion','impact','teleport','wave','heart'] as const) {
      this.load.image('fx_'+k, assetUrl(EFFECT_IMAGES[k]));
    }
  }

  private laneY(lane: number): number {
    return (this.laneEdge(lane) + this.laneEdge(lane+1)) / 2;
  }

  private laneEdge(i: number): number {
    const n = this.race.runners.length;
    return this.trackTop + laneOffset(i,n,this.laneH*n);
  }

  private laneScale(i: number): number {
    return (this.laneEdge(i+1)-this.laneEdge(i))/this.laneH;
  }

  /**
   * 큰 원본 이미지를 화면 표시 크기에 맞게 줄여 GPU 텍스처 메모리 절약 (원본 파일은 그대로).
   * 캐릭터 40장(최대 1536px)을 그대로 올리면 약 200MB → 반복 경기 시 WebGL 메모리 부족으로 탭이 충돌할 수 있음
   */
  private shrinkTextures(): void {
    for (const key of this.textures.getTextureKeys()) {
      const max = key.startsWith('char_') ? 320 : key.startsWith('fx_') || key.startsWith('ob_') ? 256 : 0;
      if (!max) continue;
      const src = this.textures.get(key).getSourceImage() as HTMLImageElement;
      const big = Math.max(src.width, src.height);
      if (!big || big <= max) continue;
      const k = max / big;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(src.width * k);
      canvas.height = Math.round(src.height * k);
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
      this.textures.remove(key);
      this.textures.addCanvas(key, canvas);
    }
  }

  create(): void {
    this.shrinkTextures();
    const n = this.race.runners.length;
    this.laneH = Math.min(138, TRACK_AREA / n);
    this.trackTop = TRACK_Y + (TRACK_AREA - n*this.laneH)*.4;
    this.bodyR = Math.min(36, this.laneH * (n>10 ? .35 : .31));
    const worldW = xOf(this.race.cfg.maxFinish) + 500;
    this.cameras.main.setBounds(0, 0, worldW, VIEW_H);
    this.cameras.main.setBackgroundColor(TRACK_THEME[this.theme].sky);

    const hasBg = this.textures.exists('bg');
    if (hasBg) this.createStadiumBg(); else this.drawStadium(worldW);
    this.drawTrack(worldW, hasBg);
    this.createObstacles();
    this.trapG = this.add.graphics().setDepth(5);
    this.finishVisM = this.race.finishLine;
    this.finishVis = this.createFinishLine();
    this.race.runners.forEach((r) => this.views.push(this.createRunnerView(r.index)));

    this.edgeG = this.add.graphics().setScrollFactor(0).setDepth(50);
    for (let i = 0; i < n; i++) {
      this.edgeTexts.push(this.add.text(0, 0, '', {
        fontFamily: 'Malgun Gothic, sans-serif', fontSize: '13px', color: '#ffffff', fontStyle: 'bold',
      }).setScrollFactor(0).setDepth(51).setOrigin(0, 0.5).setVisible(false));
    }
    this.hooks.onSnapshot(this.race.getPublic(), 0, this.race.finishLine);
  }

  // ───────────── 배경 ─────────────
  private createStadiumBg(): void {
    const height = this.trackTop - 16;
    const src = this.textures.get('bg').getSourceImage();
    // Mirror alternate panels so the skyline joins continuously as the camera pans.
    let key = 'bg';
    if (this.theme !== 'day' && this.theme !== 'night' && src instanceof HTMLImageElement) {
      const pair = this.textures.createCanvas('panorama', src.width*2, src.height);
      if (pair) {
        const context = pair.getContext();
        context.drawImage(src,0,0);
        context.save();
        context.translate(src.width*2,0);
        context.scale(-1,1);
        context.drawImage(src,0,0);
        context.restore();
        pair.refresh();
        key = 'panorama';
      }
    }
    this.standsTile = this.add.tileSprite(0, 0, VIEW_W, Math.ceil(height), key)
      .setOrigin(0).setScrollFactor(0,1).setDepth(-4).setTileScale(height/src.height);
    if (this.theme!=='day' && this.theme!=='night' && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      this.atmosphere = this.add.graphics().setDepth(-2).setScrollFactor(0,1);
    // Two offset banks of cheering lights, batched rather than individual particles.
    for (let bank=0; bank<2; bank++) {
      const lights = this.add.graphics().setDepth(-3).setScrollFactor(0,1);
      for(let i=0; i<48; i++) {
        const x = (i*251+bank*69)%VIEW_W;
        const y = height*(.5+((i*37+bank*11)%43)/100);
        const color = [0xffcf46,0x67ffff,0xff93ce][i%3];
        lights.fillStyle(color,.35).fillCircle(x,y,5);
        lights.lineStyle(2, color,1).lineBetween(x-2,y+3,x+2,y-4);
      }
      this.crowdLights.push(lights);
    }
  }

  private atmosphere?: Phaser.GameObjects.Graphics;
  private atmosphereAt = -Infinity;
  private drawAtmosphere(): void {
    const g = this.atmosphere;
    if (!g || this.time.now - this.atmosphereAt < 32) return;
    this.atmosphereAt = this.time.now;
    g.clear();
    const t = this.time.now * .001, h = this.trackTop - 22;
    // Deterministic decoration behind the runners, independent of simulation RNG.
    for (let i=0; i<52; i++) {
      const seed = i * 137.51;
      const x = (seed + 35*Math.sin(t+seed) + VIEW_W) % VIEW_W;
      const y = (seed + t*(25+i%7*6)) % h;
      if (this.theme==='blossom') {
        g.fillStyle(0xffd4ea,.87).fillEllipse(x,y,5+5*Math.cos(t*3+i),5);
      } else if (this.theme==='winter') {
        g.fillStyle(0xffffff,.84).fillCircle(x,y,1.4+i%3);
      } else if (this.theme==='volcano') {
        g.fillStyle(0xff9336,.32).fillCircle(x,h-y,5);
        g.fillStyle(0xffec89,.96).fillEllipse(x,h-y,3,6);
      } else {
        const r = 3+2.8*Math.sin(t*3+i);
        const sy = seed % (h*.68);
        const sx = (seed+VIEW_W-(t*9)%VIEW_W)%VIEW_W;
        g.fillStyle(0xe0ffff,.84).fillRect(sx-r,sy,2*r,1.6).fillRect(sx,sy-r,1.6,2*r);
      }
    }
  }

  private scrollBg(): void {
    this.drawAtmosphere();
    const sx = this.cameras.main.scrollX;
    if (this.standsTile) this.standsTile.tilePositionX = sx * .32 / this.standsTile.tileScaleX;
    this.crowdLights.forEach((lights,i) => {
      lights.alpha = (.55+.4*Math.sin(this.time.now*.005+i*Math.PI))*(venues[this.theme].music==='night'?1:.56);
      lights.y = 1.8*Math.sin(this.time.now*.009+i);
    });
  }

  private drawStadium(worldW: number): void {
    const g = this.add.graphics();
    g.fillStyle(0x34495e).fillRect(0, 0, worldW, 104);
    g.fillStyle(0x2c3e50);
    for (let y = 14; y < 104; y += 22) g.fillRect(0, y, worldW, 3);
    const colors = [0xff6b6b, 0xffd93d, 0x6bcB77, 0x4d96ff, 0xff8fab, 0xffffff, 0xc77dff];
    for (let x = 6; x < worldW; x += 13) {
      for (let row = 0; row < 4; row++) {
        if (Math.random() < 0.18) continue;
        g.fillStyle(colors[(x * 7 + row * 13) % colors.length], 0.9);
        g.fillCircle(x + (row % 2) * 6, 22 + row * 22, 4.5);
      }
    }
    g.fillStyle(0xffffff, 0.9).fillRect(0, 104, worldW, 6);
    for (let x = 300; x < worldW; x += 900) {
      const banner = this.add.text(x, 52, '꾸한성 대환장 운동회', {
        fontFamily: 'Malgun Gothic, sans-serif', fontSize: '22px', color: '#ffffff', fontStyle: 'bold',
        backgroundColor: '#e84393', padding: { x: 14, y: 6 },
      }).setOrigin(0.5).setAlpha(0.85);
      banner.setRotation(-0.03);
    }
    this.bake(g, worldW);
  }

  /** 정적 Graphics를 텍스처로 구워 매 프레임 재계산 방지 (성능) */
  private bake(g: Phaser.GameObjects.Graphics, worldW: number): void {
    const CHUNK = 2048;
    for (let x0 = 0; x0 < worldW; x0 += CHUNK) {
      const rt = this.add.renderTexture(x0, 0, Math.min(CHUNK, worldW - x0), VIEW_H).setOrigin(0, 0).setDepth(-1);
      rt.draw(g, -x0, 0);
    }
    g.destroy();
  }

  private drawTrack(worldW: number, hasBg: boolean): void {
    const g = this.add.graphics();
    const top = this.trackTop, h = this.laneH * this.race.runners.length;
    const th = TRACK_THEME[this.theme];

    const bottom = top+h;
    g.fillStyle(th.apron).fillRect(0,bottom,worldW,VIEW_H-bottom);
    for (let x=-100;x<worldW;x+=180) {
      g.fillStyle(0xffffff,.075).fillTriangle(x,bottom,x+90,bottom,x+90,VIEW_H)
        .fillTriangle(x+90,bottom,x+90,VIEW_H,x+180,VIEW_H);
    }
    if (!hasBg) g.fillStyle(th.edge).fillRect(0,110,worldW,top-110);
    // Repeating safety barrier and illuminated lane curb.
    g.fillStyle(0x17244a).fillRect(0,top-17,worldW,17);
    for(let x=0;x<worldW;x+=54) {
      g.fillStyle(x%216===0 ? 0xffc549 : th.accent).fillRect(x,top-14,51,7);
    }
    g.fillStyle(th.edge).fillRect(0,top-5,worldW,h+12);
    g.fillStyle(0xffffff,.88).fillRect(0,bottom+6,worldW,2);
    for (let i=0;i<this.race.runners.length;i++) {
      const y = this.laneEdge(i), lh = this.laneEdge(i+1)-y;
      g.fillStyle(i%2 ? th.alt : th.base).fillRect(0,y,worldW,lh+.5);
      g.fillStyle(0x310d33,.12).fillRect(0,y,worldW,lh*.16);
      g.fillStyle(0xffdfa3,.08).fillRect(0,y+lh*.82,worldW,lh*.18);
      for(let m=5;m<this.race.cfg.maxFinish;m+=5) {
        g.fillStyle(0xfff6cd,.48).fillRect(xOf(m)-1,y,2,Math.min(9,lh*.2));
      }
    }
    g.lineStyle(1.6, th.line,.76);
    for(let i=0;i<=this.race.runners.length;i++) g.lineBetween(0,this.laneEdge(i),worldW,this.laneEdge(i));
    // 거리 표시
    for (let m = 10; m <= this.race.cfg.maxFinish; m += 10) {
      g.lineStyle(1, 0xffffff, 0.25).lineBetween(xOf(m), top, xOf(m), top + h);
      g.fillStyle(0x0e2544,.92).fillRoundedRect(xOf(m)-34,bottom+9,68,26,6);
      g.fillStyle(0xffc536).fillTriangle(xOf(m)-5,bottom+9,xOf(m)+5,bottom+9,xOf(m),bottom+13);
      this.add.text(xOf(m), top + h + 12, `${m}m`, {
        fontFamily: 'Malgun Gothic, sans-serif', fontSize: '16px', color: '#ffffff', fontStyle: 'bold',
      }).setOrigin(0.5, 0).setAlpha(0.9);
    }
    // 출발선
    g.lineStyle(5, 0xffffff, 1).lineBetween(xOf(0), top, xOf(0), top + h);
    const startGate = this.addGate('gate_start', xOf(0));
    this.startGateView = startGate;
    if (!startGate) {
      this.startGateView = this.add.text(xOf(0) - 8, top - 10, 'START', {
        fontFamily: 'Arial Black, sans-serif', fontSize: '15px', color: '#ffffff',
      }).setOrigin(1, 1);
    }
    // 레인 번호
    for (let i = 0; i < this.race.runners.length; i++) {
      this.add.text(18, this.laneY(i), `${i + 1}`, {
        fontFamily: 'Arial Black, sans-serif', fontSize: `${Math.min(26, this.laneH * 0.45)}px`, color: '#ffffff',
      }).setOrigin(0, 0.5).setAlpha(0.6);
    }
    this.bake(g, worldW);
  }

  private createFinishLine(): Phaser.GameObjects.Container {
    const h = this.laneH * this.race.runners.length;
    const c = this.add.container(xOf(this.finishVisM), this.trackTop).setDepth(4);
    const g = this.add.graphics();
    const sq = 8;
    for (let y = 0; y < h; y += sq) {
      for (let k = 0; k < 2; k++) {
        g.fillStyle(((y / sq) + k) % 2 ? 0x111111 : 0xffffff).fillRect(-sq + k * sq, y, sq, sq);
      }
    }
    // 게이트는 체크무늬 판정선(x=0) 바로 위, 트랙 위쪽에 세워 레인 위 캐릭터를 가리지 않음
    const gate = this.addGate('gate_finish', 0, c);
    if (!gate) {
      g.fillStyle(0x7f8c8d).fillRect(-3, -40, 6, 40).fillRect(-3, h, 6, 30);
      g.fillStyle(0xff1744).fillTriangle(3, -40, 38, -30, 3, -20);
    }
    const label = gate
      ? this.add.text(0, -gate.displayHeight * 0.42, `${Math.round(this.finishVisM)}m`, {
        fontFamily: 'Arial Black, Malgun Gothic, sans-serif', fontSize: '22px', color: '#ffd54f',
        stroke: '#3a0a0a', strokeThickness: 6,
      }).setOrigin(0.5)
      : this.add.text(0, -46, `FINISH ${Math.round(this.finishVisM)}m`, {
        fontFamily: 'Arial Black, Malgun Gothic, sans-serif', fontSize: '16px', color: '#ffffff',
        backgroundColor: '#d63031', padding: { x: 8, y: 3 },
      }).setOrigin(0.5, 1);
    c.add([g, label]);
    c.setData('label', label);
    c.setData('gate', !!gate);
    return c;
  }

  /** START/FINISH 게이트: 발판이 트랙 위쪽 경계에 닿도록 관중석 영역에 배치 */
  private addGate(key: string, x: number, parent?: Phaser.GameObjects.Container): Phaser.GameObjects.Image | null {
    if (!this.textures.exists(key)) return null;
    const hgt = Math.min(154,this.trackTop-78);
    const img = this.add.image(parent ? 0 : x, parent ? -2 : this.trackTop - 2, key).setOrigin(0.5, 1);
    img.setScale(hgt / img.height).setDepth(4);
    parent?.add(img);
    return img;
  }

  // ───────────── 장애물 ─────────────
  private createObstacles(): void {
    const s = this.laneH / 80;
    for (const lane of this.race.obstaclesByLane) {
      for (const ob of lane) {
        const c = this.add.container(xOf(ob.pos), this.laneY(ob.lane)).setDepth(3).setScale(1,this.laneScale(ob.lane));
        const key = `ob_${ob.type}`;
        if (this.textures.exists(key)) {
          const img = this.add.image(0, 0, key);
          if (ob.type === 'zone') img.setOrigin(0, 0.5).setDisplaySize(ob.len * PXM, this.laneH * 0.8);
          else {
            const size=Math.min(94,this.laneH*.83);
            img.setDisplaySize(size,size);
          }
          c.add(img);
        } else c.add(this.drawObstacle(ob, s));
        this.obViews.set(ob.id, c);
      }
    }
  }

  private drawObstacle(ob: Obstacle, s: number): Phaser.GameObjects.GameObject[] {
    const g = this.add.graphics();
    switch (ob.type) {
      case 'ice':
        g.fillStyle(0x92e8ff,.85).fillRoundedRect(-18*s,-18*s,36*s,36*s,5*s);
        break;
      case 'bolt':
        g.fillStyle(0xffee49).fillTriangle(-12*s,0,10*s,-22*s,0,21*s);
        break;
      case 'glove':
        g.fillStyle(0xff3642).fillCircle(0,0,17*s);
        break;
      case 'banana':
        g.lineStyle(7 * s, 0xffe135).beginPath().arc(0, -6 * s, 14 * s, 0.3, Math.PI - 0.3).strokePath();
        g.fillStyle(0x6d4c41).fillCircle(-12 * s, 0, 2.5 * s);
        break;
      case 'pit':
        g.fillStyle(0x3e2723).fillEllipse(0, 4 * s, 46 * s, 22 * s);
        g.fillStyle(0x1b0f0a).fillEllipse(0, 6 * s, 34 * s, 14 * s);
        break;
      case 'rock':
        g.fillStyle(0x8d8d8d).fillPoints([
          new Phaser.Math.Vector2(-16 * s, 10 * s), new Phaser.Math.Vector2(-12 * s, -8 * s), new Phaser.Math.Vector2(0, -16 * s),
          new Phaser.Math.Vector2(14 * s, -6 * s), new Phaser.Math.Vector2(16 * s, 10 * s),
        ], true);
        g.fillStyle(0xbdbdbd).fillCircle(-3 * s, -6 * s, 4 * s);
        break;
      case 'gust':
        g.lineStyle(3 * s, 0xe0f7fa, 0.95);
        for (let i = 0; i < 3; i++) {
          g.beginPath().arc(0, (i - 1) * 12 * s, 12 * s, Math.PI * 0.2, Math.PI * 1.6).strokePath();
        }
        break;
      case 'zone': {
        const w = ob.len * PXM;
        g.fillStyle(0x7e57c2, 0.45).fillRoundedRect(0, -this.laneH * 0.4, w, this.laneH * 0.8, 8 * s);
        g.lineStyle(2, 0xd1c4e9, 0.8);
        for (let x = 10; x < w; x += 24) g.lineBetween(x, -8 * s, x + 10, 8 * s);
        break;
      }
    }
    return [g];
  }

  // ───────────── 러너 ─────────────
  private createRunnerView(i: number): RunnerView {
    const r = this.race.runners[i];
    const color = hex(r.def.color);
    const R = this.bodyR;
    const root = this.add.container(xOf(0), this.laneY(r.lane)).setDepth(10 + r.lane).setScale(this.laneScale(r.lane));
    const shadow = this.add.ellipse(0, R * 0.95, R * 1.8, R * 0.5, 0x000000, 0.25);
    const legs = this.add.graphics();
    const body = this.add.container(0, 0);
    let sheet: string | null = null;
    let img: Phaser.GameObjects.Image | null = null;
    if (this.textures.exists(texKey(r.def.id, 'run'))) {
      img = this.add.image(0, -R * 0.2, texKey(r.def.id, 'run')).setFlipX(isFlipped(r.def.id, 'run') !== this.race.reversed);
      this.fitImage(img);
      body.add(img);
      const sprint = 'sprint_'+r.def.id;
      if (this.textures.exists(sprint)) sheet = sprint;
      const canvas = sheet ? null : bakeStride(r.def.id, img.texture.getSourceImage() as HTMLImageElement | HTMLCanvasElement);
      if (canvas) {
        const key = 'stride_' + r.def.id;
        const texture = this.textures.addCanvas(key, canvas);
        if (texture) {
          for (let f=0; f<=REST; f++) texture.add(String(f),0,(f%4)*FRAME,Math.floor(f/4)*FRAME,FRAME,FRAME);
          sheet = key;
        }
      }
    } else {
      const head = this.add.circle(0, -R * 0.3, R, color).setStrokeStyle(3, 0xffffff);
      const eyeL = this.add.circle(R * 0.25, -R * 0.45, R * 0.13, 0x111111);
      const eyeR = this.add.circle(R * 0.6, -R * 0.45, R * 0.13, 0x111111);
      const initial = this.add.text(-R * 0.25, -R * 0.1, r.def.name[0], {
        fontFamily: 'Malgun Gothic, sans-serif', fontSize: `${Math.round(R * 0.85)}px`, color: '#ffffff', fontStyle: 'bold',
      }).setOrigin(0.5);
      body.add([head, eyeL, eyeR, initial]);
    }
    const fx = this.add.graphics();
    const sprite = (name: EffectName, x: number, y: number, w: number, h: number, alpha: number) =>
      this.textures.exists(`fx_${name}`)
        ? this.add.image(x, y, `fx_${name}`).setDisplaySize(w, h).setAlpha(alpha).setVisible(false) : null;
    const lines = sprite('speedlines', -R * 1.7, -R * 0.2, R * 3.4, R * 2.2, 0.85);
    const shield = sprite('shield', 0, -R * 0.2, R * 3.4, R * 3.4, 0.6);
    const dizzy = sprite('confusion', 0, -R * 1.9, R * 2, R * 2, 0.95);
    const name = this.add.text(-this.runnerSize()/2-6, 0, r.def.name, {
      fontFamily: 'Malgun Gothic, sans-serif', fontSize: `${Math.max(13, Math.round(R * 0.62))}px`, color: '#ffffff',
      fontStyle: 'bold', stroke: '#000000', strokeThickness: 4,
    }).setOrigin(1, .5);
    if (name.width > 100) name.setScale(100 / name.width);
    const badge = this.add.text(R * 1.3, -R * 0.4, '', {
      fontFamily: 'Arial Black, sans-serif', fontSize: `${Math.round(R * 0.8)}px`, color: '#ffd600',
      stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0, 0.5);
    const style = signature(r.def.id);
    const icon = this.textures.exists('signatures') ? this.add.image(0,0,'signatures',style.frame).setVisible(false) : null;
    const cast = { style, icon, level:0, start:-Infinity };
    const shell=this.add.image(0,0,'__WHITE').setVisible(false);
    const ghost = sheet && !this.reduced ? this.add.image(0,0,sheet,0).setVisible(false) : null;
    shadow.y=this.runnerSize()*.45;
    root.add([shadow, ...(ghost ? [ghost] : []), ...(icon ? [icon] : []), ...(lines ? [lines] : []), fx, legs, body, shell, ...(shield ? [shield] : []), ...(dizzy ? [dizzy] : []), name, badge]);
    return { ghost, root, shell, body, legs, fx, name, badge, color, sheet, shadow, finishAt: null, phase: (i * .618) % 1, extra: 0, cast, img, pose: 'run', tempPose: null, tempUntil: 0, lines, shield, dizzy };
  }

  private runnerSize() {
    const n=this.race.runners.length;
    const factor=n<=5 ? 1.4 : n<=10 ? 1.25 : 1;
    return Math.min(this.bodyR*3.2*factor, this.laneH*(n<=4 ? 1.04 : .99));
  }

  private fitImage(img: Phaser.GameObjects.Image): void {
    img.y=0;
    img.setScale(this.runnerSize() / Math.max(img.frame.width, img.frame.height));
  }

  /** 포즈 이미지 전환 (해당 포즈가 없으면 run 유지) */
  private applyPose(v: RunnerView, id: CharId, pose: Pose): void {
    if (!v.img || v.pose === pose) return;
    const key = this.textures.exists(texKey(id, pose)) ? texKey(id, pose) : texKey(id, 'run');
    v.pose = pose;
    v.img.setTexture(key);
    v.img.setFlipX(isFlipped(id, key === texKey(id, pose) ? pose : 'run') !== this.race.reversed); // 역주행에서는 캐릭터도 왼쪽을 향함
    this.fitImage(v.img);
  }

  private tempPose(i: number, pose: Pose, ms: number): void {
    const v = this.views[i];
    if (!v.img) return;
    v.tempPose = pose;
    v.tempUntil = this.time.now + ms;
  }

  // ───────────── 루프 ─────────────
  update(_time: number, delta: number): void {
    const race = this.race;
    let capture = false;
    let rate = 1;
    if (this.phaseState === 'countdown') {
      this.cdMs -= delta;
      const n = Math.max(0, Math.ceil(this.cdMs / 1000));
      if (n !== this.lastCount) {
        this.lastCount = n;
        this.hooks.onCountdown(n);
      }
      if (this.cdMs <= 0) {
        this.phaseState = 'running';
        this.flushEvents();
      }
    } else if (this.phaseState === 'running') {
      if (!this.sprint && !this.reduced && !race.finishedCount && isSprint(race.runners.map(r=>r.pos),race.finishLine)) {
        this.sprint = true;
        this.slowMs = SLOW_MS;
      }
      if (this.slowMs > 0 && !race.finishedCount) {
        this.slowMs -= delta;
        rate = SLOW_RATE;
      }
      if (this.slow !== (rate < 1)) {
        this.slow = rate < 1;
        this.hooks.onSlow(this.slow);
      }
      this.acc += (Math.min(delta, 250) / 1000) * this.hooks.getSpeed() * rate;
      let guard = 0;
      while (this.acc >= race.cfg.dt && !race.done && guard++ < 120) {
        const before = race.finishedCount;
        race.step();
        if (!before) recordFinish(race);
        this.acc -= race.cfg.dt;
        if (!before && race.finishedCount && !race.forcedEnd) {
          capture = true;
          this.gateMove?.stop();
          this.finishVisM = race.physicalPos(race.finishLine);
          this.finishVis.x = xOf(this.finishVisM);
          this.finishVis.getData('label').setText(this.finishVisM+'m');
          break;
        }
      }
      this.flushEvents();
      if (race.done) {
        this.phaseState = 'ending';
        this.endTimer = 680;
        if (this.slow) this.hooks.onSlow(false);
      }
    } else if (this.phaseState === 'ending') {
      this.endTimer -= delta;
      if (this.endTimer <= 0) {
        this.phaseState = 'done';
        this.hooks.onDone(this.photo);
        return;
      }
    }

    // Several render frames can share a simulation step during slow motion.
    if (this.snapshotStep !== race.stepCount) {
      this.snapshot = race.getPublic();
      this.snapshotStep = race.stepCount;
    }
    const pub = this.snapshot;
    const alpha = this.phaseState === 'running' ? Math.min(1, this.acc / race.cfg.dt) : 1;
    if (capture) {
      const instant = Math.min(...pub.map(p=>p.finishTime ?? Infinity));
      const still = pub.map(p=>({...p,finished:false,
        pos:crossingProgress(p.prevPos,p.pos,p.finishTime,race.t-race.cfg.dt,race.cfg.dt,instant)}));
      this.renderRunners(still,1,delta*rate);
    } else this.renderRunners(pub, alpha, delta*rate);
    this.renderTraps();
    this.renderObstacles();
    for (const v of this.views) {
      v.name.setVisible(!capture);
      if (capture) {
        v.ghost?.setVisible(false);
        v.shell.setVisible(false);
        v.cast.icon?.setVisible(false);
        v.fx.clear();
        v.lines?.setVisible(false);
        v.dizzy?.setVisible(false);
        v.shield?.setVisible(false);
      }
    }
    this.updateCamera(pub, delta);
    this.renderEdges(pub);
    this.scrollBg();
    const age=race.t-hazard.at;
    if(race.disaster && age>=0 && age<1.5 && !capture){
      const points=race.disaster.hit.map(i=>{
        const root=this.views[i].root;
        return {x:root.x-this.cameras.main.scrollX,y:root.y+this.laneH*.22};
      });
      this.riskFx??=this.add.graphics().setScrollFactor(0).setDepth(9);
      drawDisaster(this.riskFx,this.theme,age,points,Math.min(this.laneH,74),this.reduced);
    }else if(this.riskFx){
      this.riskFx.destroy();
      this.riskFx=undefined;
    }
    if (capture) {
      // Snapshot the rendered track only. DOM banners never cover the photo.
      const cam = this.cameras.main;
      const line = .5 + (this.finishVis.x-cam.scrollX-VIEW_W/2)*cam.zoom/VIEW_W;
      const lanes = pub.map(p=>.5+(this.laneY(p.lane)-cam.scrollY-VIEW_H/2)*cam.zoom/VIEW_H);
      const heights = pub.map(p=>this.laneScale(p.lane)*this.laneH*cam.zoom);
      this.game.renderer.snapshot(image=>{
        if (image instanceof HTMLImageElement && image.naturalWidth) this.photo = {src:image.src,line,lanes,heights};
      },'image/png');
      this.snapTimer = 0;
    }

    this.snapTimer -= delta;
    if (this.snapTimer <= 0) {
      this.snapTimer = 100;
      this.hooks.onSnapshot(pub, race.t, race.finishLine);
    }
  }

  private visPos(p: PublicRunner, alpha: number): number {
    return p.prevPos + (p.pos - p.prevPos) * alpha;
  }

  private renderRunners(pub: PublicRunner[], alpha: number, delta: number): void {
    const R = this.bodyR;
    const now = this.time.now;
    for (const p of pub) {
      const v = this.views[p.index];
      if (p.finished) v.extra = Math.min(2.5, v.extra + (delta / 1000) * 2.2 * Math.max(0, 1 - v.extra / 2.5) + 0.002);
      const x = xOf(this.race.physicalPos(this.visPos(p, alpha) + v.extra));
      // Simulation applies the push instantly. Animate only its visible travel.
      const hit=v.impact;
      const recoil=hit && (hit.kind==='glove'||hit.kind==='gust') && !p.finished
        ? hit.direction*PXM*this.race.cfg.obstacle.gust.push*Math.max(0,1-(this.race.t-hit.start)/.26)**2 : 0;
      const age=this.race.t-(v.mischief?.start??0);
      if(p.finished||age>=1.05)v.mischief=undefined;
      const effect=v.mischief?.effect;
      const travel=effect==='exchange'?Math.min(1,age/.85):Math.min(1,age/.48);
      const offset=(v.mischief?.dx??0)*(1-travel*travel*(3-2*travel));
      const liftAge=(this.race.t-hazard.at)/hazard.duration;
      const lift=this.theme==='space'&&!this.reduced&&liftAge>0&&liftAge<1&&this.race.disaster?.hit.includes(p.index)
        ? Math.sin(liftAge*Math.PI)*Math.min(35,this.laneH*.32):0;
      v.root.setPosition(x+recoil+offset, this.laneY(p.lane)-lift);
      const running = this.phaseState !== 'countdown' && (!p.finished || v.extra < 2.4);
      const spd = p.finished ? 1.5 : Math.max(0.6, p.speed);
      const dir = this.race.reversed ? -1 : 1;
      const waiting = this.phaseState === 'countdown';
      if (p.finished && v.finishAt === null) v.finishAt = now;
      const elapsed = v.finishAt === null ? 0 : now - v.finishAt;
      const podium = p.finished && p.rank <= 3 && (elapsed > 520 || this.race.done);
      if(v.impact && (p.finished || this.race.t-v.impact.start>=impacts[v.impact.kind][2]))v.impact=undefined;
      const stepping = running && (this.race.runners[p.index].frozenUntil??0)<=this.race.t && !p.fallen && !podium && (!v.impact || v.impact.kind==='zone');
      v.shell.setVisible(false);
      v.body.setScale(1).setX(0);
      if (stepping) v.phase = nextPhase(v.phase, spd, delta);
      const drawn = v.sheet?.startsWith('sprint_');
      const frame = stepping ? Math.floor(v.phase * 8) : drawn ? (waiting ? 1 : 2) : waiting ? READY : REST;
      const wave = Math.sin(v.phase * Math.PI * 2);
      const breath = Math.sin(now * .005 + p.index);
      const bounce = podium && elapsed < 1400 ? Math.abs(Math.sin(elapsed * Math.PI / 700)) : 0;
      const bob = waiting ? breath * R * .05 : podium ? -bounce * R * .52 : 0;
      v.body.y = bob + (p.fallen ? R * .35 : 0);
      v.shadow.setScale(1 - bounce * .3,1).setAlpha(.25 - bounce * .12);
      const launch = Math.max(0,1-this.race.t/.42);
      const lean = waiting ? .17 + .03 * breath : p.dashing ? .21 : p.slowed ? .14*wave : p.boosted ? .12 : .19*launch;
      if (waiting || launch>0) {
        v.body.scaleY=1-.12*launch;
        v.body.y+=this.runnerSize()*.06*launch;
      }
      v.body.setRotation(dir * (p.fallen ? 1.3 : p.confused ? Math.sin(now / 80) * .25 : lean));
      v.legs.clear();
      if (v.img) {
        const pose: Pose = podium ? 'victory' : v.tempPose && v.tempUntil > now ? v.tempPose : 'run';
        const readyKey = 'ready_'+p.id;
        if (waiting && this.textures.exists(readyKey)) {
          if (v.img.texture.key !== readyKey) {
            v.img.setTexture(readyKey).setFlipX(false);
            this.fitImage(v.img);
          }
          v.body.setRotation(0).setScale(1);
          v.body.y = bob + this.runnerSize()*.04;
        } else if (pose === 'run' && v.sheet) {
          if (v.img.texture.key !== v.sheet) {
            v.pose = 'run';
            v.img.setTexture(v.sheet, String(frame)).setFlipX(drawn ? this.race.reversed : isFlipped(p.id, 'run') !== this.race.reversed);
            this.fitImage(v.img);
          } else if (v.img.frame.name !== String(frame)) v.img.setFrame(String(frame));
        } else this.applyPose(v, p.id, pose);
      } else if (!p.fallen) {
        const swing = stepping ? wave * R * .55 : 0;
        v.legs.lineStyle(Math.max(3, R * .2), 0x333333)
          .lineBetween(0, R*.55, swing, R*.95).lineBetween(0, R*.55, -swing, R*.95);
      }

      if (v.ghost) {
        const trail = stepping && !p.finished && (p.boosted || p.dashing) && v.img?.texture.key===v.sheet;
        v.ghost.setVisible(!!trail);
        if (trail && v.img) v.ghost.setFrame(String((frame+7)%8)).setScale(v.img.scaleX)
          .setFlipX(v.img.flipX).setPosition(-dir*R*1.4,bob).setAlpha(p.dashing ? .34 : .21);
      }
      // 상태 효과
      const g = v.fx.clear();
      if (!this.reduced && stepping && launch > 0) {
        for(let j=0;j<7;j++){
          const t=(1-launch)*(1+j*.16);
          g.fillStyle(j%2?0xffdfaa:0xffffff, .6*launch)
            .fillCircle(-dir*R*(.4+2*t),R*(1.25-t*(j%3)*.32),R*(.14+t*.18));
        }
      }
      if (stepping && spd > 2) {
        const t = (v.phase * 2) % 1;
        g.fillStyle(0xffe6b8, .56 * (1-t)).fillCircle(-dir * R * (.5 + 1.6*t), R*(1.12 - .55*t), R*(.1+.22*t));
        if (p.boosted || p.dashing) {
          g.fillStyle(0xffffff,.7*(1-t)).fillCircle(-dir * R*(1+2*t), R*(.85-t), R*.15);
        }
      }
      renderCast(v.cast,g,now,R,dir,p.finished);
      v.lines?.setVisible(p.boosted || p.dashing).setFlipX(dir < 0).setX(-dir * (R * 1.7 + ((now / 6) % 8)));
      v.shield?.setVisible(p.immune).setRotation(now / 900);
      v.dizzy?.setVisible(p.confused).setRotation(now / 160);
      if ((p.boosted || p.dashing) && !v.lines) {
        g.lineStyle(3, 0xffffff, 0.8);
        for (let k = 0; k < 3; k++) {
          const ox = -dir * (R * 1.3 + ((now / 3 + k * 37) % 40));
          g.lineBetween(ox, -R * 0.7 + k * R * 0.5, ox - dir * R * (p.dashing ? 2.2 : 1), -R * 0.7 + k * R * 0.5);
        }
      }
      if (p.dashing) {
        for (let k = 1; k <= 4; k++) g.fillStyle(v.color, 0.35 - k * 0.07).fillCircle(-dir * k * R * 0.9, -R * 0.3, R * 0.9);
      }
      if (p.immune && !v.shield) g.lineStyle(3, 0x80deea, 0.9).strokeCircle(0, -R * 0.3 + bob, R * 1.35);
      if (p.slowed && !p.finished) {
        g.fillStyle(0x4fc3f7, 0.9);
        for (let k = 0; k < 2; k++) g.fillCircle(-R * 0.8 + k * R * 1.4, -R * 1.25 + ((now / 12 + k * 20) % 14), R * 0.13);
      }
      if (p.confused && !v.dizzy) {
        g.fillStyle(0xffeb3b, 1);
        for (let k = 0; k < 3; k++) {
          const a = now / 200 + (k * Math.PI * 2) / 3;
          g.fillCircle(Math.cos(a) * R * 0.9, -R * 1.4 + Math.sin(a) * R * 0.3, R * 0.14);
        }
      }
      if(v.impact)animateImpact(v.impact,this.race.t,v.body,v.shell,g,R,this.views.length>10);
      if(v.mischief)drawMischief(v.mischief,age,R,dir,v.body,g);
      // Keep labels in the runner's lane, switching sides near the camera edges.
      const camera = this.cameras.main;
      const inset = VIEW_W*(1-1/camera.zoom)/2;
      const sx = v.root.x-camera.scrollX;
      const gap = this.runnerSize()/2+6;
      const needed = (gap+v.name.displayWidth)*v.root.scaleX;
      const right = sx-inset < needed || (dir<0 && VIEW_W-inset-sx >= needed);
      v.name.setOrigin(right ? 0 : 1,.5).setX(right ? gap : -gap);
      v.badge.setOrigin(right ? 1 : 0,.5).setX(right ? -gap : gap).setText(p.finished ? '✓' : '');
      v.root.setDepth(10 + p.lane);
    }
  }

  private renderObstacles(): void {
    const cam = this.cameras.main;
    const half = VIEW_W/(2*cam.zoom) + 200;
    const center = cam.scrollX + VIEW_W/2;
    for (const lane of this.race.obstaclesByLane) {
      for (const ob of lane) {
        const c = this.obViews.get(ob.id)!;
        // 반전 시 장애물은 내부 진행 좌표만 거울 변환. 화면에는 원래 물리 위치에 그대로 보인다.
        const visualPos = this.race.reversed
          ? this.race.physicalPos(ob.pos + (ob.type === 'zone' ? ob.len : 0))
          : ob.pos;
        const x = xOf(visualPos);
        if (Math.abs(x-center)>half+xOf(ob.len)-xOf(0)) {
          if (c.visible) c.setVisible(false);
          continue;
        }
        if (c.x !== x) c.setX(x);
        const beyond = this.race.reversed
          ? ob.pos >= this.race.finishLine - 0.5 || ob.pos < 0
          : ob.pos >= this.finishVisM - 0.5;
        if (ob.state === 'destroyed' || beyond) { c.setVisible(false); continue; }
        c.setVisible(true);
        const spent = ob.state === 'hit' && ob.type !== 'zone';
        const pulse = this.reduced || ob.state!=='idle' ? 0 : Math.sin(this.time.now*.006+ob.id);
        const gap=ob.pos-this.laneRunners[ob.lane].pos;
        const incoming=!this.reduced && ob.state==='idle' && gap>0 && gap<2.8;
        if(incoming && ob.type==='glove'){
          c.x+=(this.race.reversed?-1:1)*this.bodyR*Math.sin(Math.PI*gap/2.8)*.66;
        }
        const lift = ob.type==='bolt' || ob.type==='gust' ? -.12+.08*pulse : .08;
        const drop=incoming && ob.type==='rock' ? .32*Math.sin(Math.PI*gap/2.8) : 0;
        c.setY(this.laneY(ob.lane)+this.laneH*(lift-drop));
        c.setAlpha(spent?.28:1).setScale(ob.type==='glove' && this.race.reversed?-1:1,
          this.laneScale(ob.lane)*(spent?.52:1+.045*pulse));
      }
    }
  }

  private renderTraps(): void {
    const g = this.trapG.clear();
    const s = this.laneH / 80;
    for (const tr of this.race.traps) {
      if (tr.done) continue;
      const x = xOf(this.race.physicalPos(tr.pos)), y = this.laneY(tr.lane);
      g.fillStyle(0x6a1b9a, 0.9).fillRect(x - 12 * s, y + 4 * s, 24 * s, 6 * s);
      g.fillStyle(0xe1bee7);
      for (let k = -1; k <= 1; k++) g.fillTriangle(x + k * 8 * s - 4 * s, y + 4 * s, x + k * 8 * s + 4 * s, y + 4 * s, x + k * 8 * s, y - 8 * s);
    }
  }

  private updateCamera(pub: PublicRunner[], delta: number): void {
    const cam = this.cameras.main;
    const shot = frameRace(pub, this.race.finishLine);
    const k = 1-Math.exp(-Math.min(delta,100)*.006);
    const intro = this.phaseState==='countdown' && !this.reduced;
    const zoom = intro ? 1+.09*Math.sin(Math.PI*this.cdMs/3000)**2 : cam.zoom + (shot.zoom-cam.zoom)*k;
    cam.setZoom(zoom);
    const half = VIEW_W/(2*zoom);
    const anchor = this.race.reversed ? 1-shot.anchor : shot.anchor;
    const target = xOf(this.race.physicalPos(shot.focus)) - (anchor-.5)*2*half;
    const max = xOf(this.race.cfg.maxFinish)+500-half;
    const center = cam.scrollX+VIEW_W/2;
    cam.scrollX = Phaser.Math.Clamp(center+(target-center)*k,half,max)-VIEW_W/2;
    const bottom = this.laneEdge(pub.length);
    const inset = VIEW_H*(1-1/zoom)/2;
    cam.scrollY = Math.max(0, inset-(VIEW_H-bottom-40));
  }

  /** 화면 밖 캐릭터 위치 표시 */
  private renderEdges(pub: PublicRunner[]): void {
    const g = this.edgeG.clear();
    const cam = this.cameras.main;
    const leadPos = Math.max(...pub.map((p) => p.pos));
    const inset = VIEW_W*(1-1/cam.zoom)/2;
    g.y = -cam.scrollY;
    pub.forEach((p, i) => {
      const t = this.edgeTexts[i];
      const sx = xOf(this.race.physicalPos(p.pos)) - cam.scrollX;
      const off = sx < inset+12 ? 'left' : sx > VIEW_W-inset-12 ? 'right' : null;
      if (!off) { t.setVisible(false); return; }
      const y = this.laneY(p.lane);
      const label = off === 'left' ? `◀ ${p.name}  -${(leadPos - p.pos).toFixed(1)}m` : `${p.name} ▶`;
      t.setText(label).setVisible(true);
      const w = t.width + 16;
      const x = off === 'left' ? inset+4 : VIEW_W-inset-4-w;
      g.fillStyle(this.views[i].color, 0.92).fillRoundedRect(x, y - 12, w, 24, 8);
      g.lineStyle(2, 0xffffff, 0.9).strokeRoundedRect(x, y - 12, w, 24, 8);
      t.setPosition(x + 8, y-cam.scrollY);
    });
  }

  // ───────────── 이벤트 연출 ─────────────
  private flushEvents(): void {
    const evs = this.race.events;
    if (this.evCursor >= evs.length) return;
    const batch = evs.slice(this.evCursor);
    this.evCursor = evs.length;
    for (const e of batch) this.fxFor(e);
    this.hooks.onEvents(batch);
  }

  private posOf(i: number): { x: number; y: number } {
    const r = this.race.runners[i];
    return { x: xOf(this.race.physicalPos(r.pos + this.views[i].extra)), y: this.laneY(r.lane) - this.bodyR * 0.3 };
  }

  private fxFor(e: RaceEvent): void {
    const R = this.bodyR;
    switch (e.type) {
      case 'skill':
      case 'ult': {
        const i = e.actor!;
        const r = this.race.runners[i];
        const v = this.views[i];
        const ult = e.type === 'ult';
        const level = ult ? 3 : e.skillId === r.def.skills[1].id ? 2 : 1;
        const now = this.time.now;
        if (!canPlayEffect(level,v.cast.level,now-v.cast.start)) break;
        v.cast.level = level;
        v.cast.start = now;
        this.tempPose(i, ult ? 'ultimate' : 'skill', ult ? 760 : 390);
        const finale = this.race.finishedCount > 0 || this.race.runners.some(x => this.race.finishLine-x.pos <= 18);
        if (ult && !finale && now-this.lastImpact > 1250) {
          this.lastImpact = now;
          this.ring(this.posOf(i).x,this.posOf(i).y,v.cast.style.tint,R*2.3);
          if (!matchMedia('(prefers-reduced-motion: reduce)').matches) this.cameras.main.shake(105,.0016);
        }
        break;
      }
      case 'obstacleHit': {
        const { x, y } = this.posOf(e.actor!);
        const kind=e.obstacle!;
        const [word,color]=impacts[kind];
        const direction=this.race.reversed?-1:1;
        const pushed=kind==='glove'||kind==='gust';
        const contact=pushed?x+direction*this.race.cfg.obstacle.gust.push*PXM:x;
        this.popText(contact,y-R*1.4,word,color,this.views.length>10?14:19);
        if(!this.reduced) {
          this.views[e.actor!].impact={kind,start:e.t,direction};
          if(pushed){
            this.ring(contact,y,kind==='gust'?0x79ffff:0xffc340,R*1.4);
          }
        }
        break;
      }
      case 'obstacleDodge':
      case 'obstacleImmune': {
        const { x, y } = this.posOf(e.actor!);
        this.popText(x, y - R * 1.4, e.type === 'obstacleImmune' ? '무시!' : '회피!', '#69f0ae', 14);
        break;
      }
      case 'debuff': {
        const a = this.posOf(e.actor!), b = this.posOf(e.target!);
        this.projectile(a.x, a.y, b.x, b.y, 0xff5252);
        this.time.delayedCall(260, () => {
          this.popText(b.x, b.y - R * 1.4, '감속!', '#4fc3f7', 14);
          this.fxImg('impact', b.x, b.y, { size: R * 2.4, dur: 500 });
        });
        break;
      }
      case 'blocked': {
        const b = this.posOf(e.target!);
        if (!this.fxImg('shield', b.x, b.y, { size: R * 3.2, dur: 650 })) this.ring(b.x, b.y, 0x80deea, R * 2.2);
        this.popText(b.x, b.y - R * 1.4, '막음!', '#80deea', 14);
        break;
      }
      case 'teleport': {
        const r = this.race.runners[e.actor!];
        const y = this.laneY(r.lane) - R * 0.3;
        const ok = this.fxImg('teleport', xOf(this.race.physicalPos(e.from!)), y, { size: R * 3.6, dur: 700, force: true });
        this.fxImg('teleport', xOf(this.race.physicalPos(e.to!)), y, { size: R * 4.2, to: 1.2, spin: -90, dur: 900, force: true });
        if (!ok) { this.ring(xOf(this.race.physicalPos(e.from!)), y, 0xb39ddb, R * 2.5); this.burst(xOf(this.race.physicalPos(e.to!)), y, 0xd1c4e9, 16, R * 2.5); }
        break;
      }
      case 'dash': {
        const { x, y } = this.posOf(e.actor!);
        if (!this.fxImg('speedlines', x, y, { size: R * 5, h: R * 3.3, dx: R * 4, dur: 800, force: true })) this.burst(x, y, 0xffffff, 14, R * 2);
        break;
      }
      case 'push': {
        const b = this.posOf(e.target!);
        if (!this.fxImg('wave', b.x + R, b.y, { size: R * 3.6, dx: -R * 4, dur: 750 })) this.wave(b.x, this.laneY(this.race.runners[e.target!].lane));
        break;
      }
      case 'swap': {
        if (e.label === 'fallback') break;
        const a = this.posOf(e.actor!), b = this.posOf(e.target!);
        if (!this.fxImg('teleport', a.x, a.y, { size: R * 3.6, dur: 800, force: true })) this.ring(a.x, a.y, 0xffd54f, R * 3);
        if (!this.fxImg('teleport', b.x, b.y, { size: R * 3.6, dur: 800, force: true })) this.ring(b.x, b.y, 0xffd54f, R * 3);
        this.popText(a.x, a.y - R * 1.6, '⇄ 위치 교환!', '#ffd54f', 18);
        break;
      }
      case 'trapHit': {
        const b = this.posOf(e.target!);
        this.popText(b.x, b.y - R * 1.4, '함정!', '#ce93d8', 15);
        this.fxImg('impact', b.x, b.y, { size: R * 2.6, dur: 550 });
        break;
      }
      case 'kkuroHit': {
        if(this.reduced) break;
        const v=this.views[e.target!];
        const dx=((e.from??0)-(e.to??0))*PXM*(this.race.reversed?-1:1);
        v.mischief={effect:e.label as TrickHit,start:e.t,dx};
        if(e.label!=='blocked')v.impact=undefined;
        break;
      }
      case 'kkuro':
        if (!this.reduced && e.trick==='quake')this.cameras.main.shake(320,.005);
        break;
      case 'cheer': {
        const { x, y } = this.posOf(e.actor!);
        this.popText(x, y - R * 1.6, '👏 응원 버프!', '#ffeb3b', 16);
        if (!this.fxImg('heart', x, y - R, { size: R * 3, dur: 900 })) this.burst(x, y, 0xffeb3b, 12, R * 2);
        break;
      }
      case 'reverseWorld': {
        // 실제 경기장의 0m가 결승이 되며 기존 START 간판은 숨긴다.
        this.startGateView?.setVisible(false);
        this.finishVisM = 0;
        this.finishVis.x = xOf(0);
        const label = this.finishVis.getData('label') as Phaser.GameObjects.Text;
        label.setText(this.finishVis.getData('gate') ? '0m' : 'FINISH 0m');
        // 화면에 보이는 모든 캐릭터의 얼굴 방향을 즉시 반전한다.
        for (const v of this.views) {
          if (v.img) v.img.setFlipX(!v.img.flipX);
        }
        this.cameras.main.flash(650, 130, 80, 230, false);
        this.cameras.main.shake(520, 0.01);
        break;
      }
      case 'finishMove': {
        const label = this.finishVis.getData('label') as Phaser.GameObjects.Text;
        this.gateMove = this.tweens.addCounter({
          from: e.from!, to: e.to!, duration: 1800, ease: 'Back.easeOut',
          onUpdate: (tw) => {
            this.finishVisM = tw.getValue() ?? e.to!;
            this.finishVis.x = xOf(this.finishVisM);
            label.setText(this.finishVis.getData('gate') ? `${Math.round(this.finishVisM)}m` : `FINISH ${Math.round(this.finishVisM)}m`);
          },
        });
        // 단축(청록)과 연장(주황, 150m는 금색)을 색·문구로 구분
        const kind = finishKind(e.from!, e.to!);
        const col = kind === 'shorten' ? [60, 220, 255] : kind === 'mega' ? [255, 200, 40] : [255, 110, 40];
        this.cameras.main.flash(260, col[0], col[1], col[2], false);
        this.cameras.main.shake(kind === 'mega' ? 600 : 400, kind === 'mega' ? 0.009 : 0.006);
        this.time.delayedCall(900, () => this.popText(
          xOf(e.to!), this.trackTop - 8,
          kind === 'shorten' ? `⚡ ${e.to}m 단축!` : kind === 'mega' ? `💥 ${e.to}m 대연장!` : `🔥 ${e.to}m 연장!`,
          kind === 'shorten' ? '#7ff3ff' : '#ffd54f', 26,
        ));
        break;
      }
      case 'finish': {
        const r = this.race.runners[e.actor!];
        // Keep the first crossing unobstructed, then celebrate on the lane.
        this.time.delayedCall(90,()=>this.burst(xOf(this.race.physicalPos(this.race.finishLine)), this.laneY(r.lane), 0xffd600, 8, R * 2));
        break;
      }
    }
  }

  /**
   * 공통 이펙트 이미지 1회 재생 (확대·회전·이동·페이드 후 자동 정리). 이미지가 없으면 false.
   * 동시 표시 상한(MAX_FX)을 넘으면 force가 아닌 연출은 생략해 화면 가림을 막는다.
   */
  private fxImg(
    name: EffectName, x: number, y: number,
    o: { size: number; h?: number; to?: number; dur?: number; spin?: number; dx?: number; force?: boolean; depth?: number },
  ): boolean {
    const key = `fx_${name}`;
    if (!this.textures.exists(key)) return false;
    if (this.activeFx >= MAX_FX && !o.force) return true;
    this.activeFx++;
    const img = this.add.image(x, y, key).setDepth(o.depth ?? 33).setAlpha(0.95);
    img.setDisplaySize(o.size, o.h ?? o.size);
    const sx = img.scaleX, sy = img.scaleY;
    img.setScale(sx * 0.45, sy * 0.45);
    this.tweens.add({
      targets: img,
      scaleX: sx * (o.to ?? 1), scaleY: sy * (o.to ?? 1),
      x: x + (o.dx ?? 0), angle: o.spin ?? 0,
      alpha: { value: 0, ease: 'Quad.easeIn' },
      duration: o.dur ?? 700, ease: 'Cubic.easeOut',
      onComplete: () => { img.destroy(); this.activeFx--; },
    });
    return true;
  }

  private popText(x: number, y: number, text: string, color: string, size: number, bg?: number): void {
    const t = this.add.text(x, y, text, {
      fontFamily: 'Malgun Gothic, sans-serif', fontSize: `${size}px`, color, fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 4,
      backgroundColor: bg !== undefined ? Phaser.Display.Color.IntegerToColor(bg).rgba.replace(/[\d.]+\)$/, '0.55)') : undefined,
      padding: bg !== undefined ? { x: 6, y: 2 } : undefined,
    }).setOrigin(0.5, 1).setDepth(40);
    this.tweens.add({ targets: t, y: y - 36, alpha: 0, duration: 1300, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  private burst(x: number, y: number, color: number, count: number, radius: number): void {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const c = this.add.circle(x, y, 3 + Math.random() * 3, color).setDepth(35);
      this.tweens.add({
        targets: c, x: x + Math.cos(a) * radius, y: y + Math.sin(a) * radius, alpha: 0, scale: 0.3,
        duration: 500 + Math.random() * 300, ease: 'Cubic.easeOut', onComplete: () => c.destroy(),
      });
    }
  }

  private ring(x: number, y: number, color: number, r: number): void {
    const c = this.add.circle(x, y, 8).setStrokeStyle(4, color).setDepth(34);
    this.tweens.add({ targets: c, radius: r, alpha: 0, duration: 600, ease: 'Cubic.easeOut', onComplete: () => c.destroy() });
  }

  private projectile(x1: number, y1: number, x2: number, y2: number, color: number): void {
    const c = this.add.circle(x1, y1, 6, color).setDepth(36);
    this.tweens.add({ targets: c, x: x2, y: y2, duration: 260, ease: 'Quad.easeIn', onComplete: () => c.destroy() });
  }

  private wave(x: number, y: number): void {
    const w = this.add.ellipse(x + 60, y, 50, this.laneH * 0.9, 0x29b6f6, 0.6).setDepth(33);
    this.tweens.add({ targets: w, x: x - 140, alpha: 0, scaleX: 2, duration: 700, onComplete: () => w.destroy() });
  }
}
