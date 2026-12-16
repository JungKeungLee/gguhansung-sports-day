import { assetUrl } from '../game/images';
import { blade, hub, portalRing, stud } from './hardware';
import { drawArena } from './arena';
// 핀볼 레이스 공통 씬 (Phaser 3 내장 Matter.js 물리). 맵별 장애물은 maps.ts 에서 생성
// 구조: 넓은 출발 공간(동시 출발) → 분산 핀 → 맵(기존 좌표를 아래로 평행이동) → V자 깔때기·회전 막대 → 단일 결승 입구
import Phaser from 'phaser';
import { Rng } from '../game/rng';
import { type BallRecord, type BallSpec, ballLabel, orderSameStep } from './entries';
import { type SkillKind, type SkillState, SKILL_KINDS, PinballSkills, assignSkills } from './skills';
import { type EventKind, EVENT_KINDS, MAP_EVENTS, PinballEvents } from './events';
import { GateBurst } from './gateBurst';
import { MAP_EXT, type MapApi, type MapId, type MapTheme, buildPinballMap, mapInfo, mapPhysics, finishFlipperMount, finishFlipperAngle, finishFlipVelocity, outsideFinishFunnel, WALL_ROTOR, type WallRotorDirection, wallRotorAngle, wallRotorContact } from './maps';

// Phaser 에 포함된 Matter.js (신규 라이브러리 아님)
const M = (Phaser.Physics.Matter as unknown as { Matter: { Body: typeof MatterJS.Body; Bodies: typeof MatterJS.Bodies; Sleeping: { set(b: MatterJS.BodyType, s: boolean): void } } }).Matter;
/** 휴면 중인 공을 깨움 (휴면 공은 직접 속도를 줘도 움직이지 않으므로, 공을 움직이기 전에 항상 호출) */
const wake = (b: MatterJS.BodyType) => { if (b.isSleeping) M.Sleeping.set(b, false); };

export const PB_VIEW_W = 800;
export const PB_VIEW_H = 800;
const W = 800;                 // 맵 가로
const BALL_R = 13;             // 공 반지름 (지름 26px)
const PIN_R = 7;
const PIN_LAYER_HEIGHT = 800;
const PIN_LAYER_PADDING = 40;
const WALL_ROTOR_BUCKET = 96;
const WALL_ROTOR_COOLDOWN = 180;
const WALL_ROTOR_REACH = WALL_ROTOR.length / 2 + WALL_ROTOR.thickness / 2 + BALL_R;
const WALL = 40;

// ───── 단일 출발 입구 (공 지름 기준) ─────
const START_BOTTOM = 600;               // 출발 공간 아래 끝
const START_COLS = 20;
const START_COL_GAP = 34;
const START_ROW_GAP = 37;
const START_FIRST_ROW = 76;
const START_ROWS = 1 + Math.floor((START_BOTTOM - START_FIRST_ROW - BALL_R - 1) / START_ROW_GAP);
const MAP_DY = 500;                     // 기존 맵 좌표(출발 구역 ~300 이하)를 출발 공간·분산 핀 아래로 평행이동
const LOGICAL_FINISH = 2980 + MAP_EXT;            // 맵 좌표계의 결승 구역 기준 (맵 생성용)
// ───── 결승 단일 입구: 넓은 구역 → V자 깔때기 → 좁은 입구 → 세로 통로 안의 FINISH 판정선 ─────
const FIN_TOP = 2950 + MAP_EXT + MAP_DY;          // 결승 깔때기 시작 높이 (맵 장애물 아래)
const FIN_DEG = 45;                     // 가파른 깔때기: 아치(2개가 양쪽에 기대 막힘) 감소
const FIN_GAP = 46;                     // 결승 입구 폭 ≈ 지름 1.77배 (2개 나란히=52px 불가)
const FIN_GATE_Y = FIN_TOP + Math.tan((FIN_DEG * Math.PI) / 180) * (W / 2 - FIN_GAP / 2 - WALL);
export const FINISH_Y = FIN_GATE_Y + 34; // 판정선: 입구 아래 세로 통로 안
const H = FINISH_Y + 300;              // 맵 세로 (통로 아래 수거 공간)

// 끼임 복구 (기본 맵 테스트 후 조정한 값)
const STUCK_MOVE_PX = 4;       // 이 거리 이상 움직이면 정상 이동으로 간주
const STUCK_MS = 1700;         // 이 시간 동안 거의 안 움직이면 끼임으로 판단
const NUDGE_SPEED = 3.2;       // 끼인 공에 주는 작은 속도 (강제 완주 아님)
const GATE_IDLE_MS = 900;      // 결승 입구 위에 공이 있는데 이 시간 동안 아무도 못 지나가면 입구 위 공들을 살짝 흔듦
const STEP_MS = 1000 / 60;     // 물리 고정 시간 간격 — 배속은 스텝 '횟수'로만 조절 (간격·속도·중력 불변)
export const LARGE_FIELD_BALL_COUNT = 520;
const LARGE_FIELD_FRAME_BUDGET_MS = [0, 10, 14, 18]; // 큰 경기에서 렌더링 전에 물리 스텝이 오래 쌓이지 않도록 제한
const MAX_STEPS_PER_FRAME = 12; // 느린 프레임에서 따라잡기 상한
const PORTAL_R = 22;           // 공 중심이 포털 중심에서 이 거리 안이면 진입
const PORTAL_COOLDOWN = 1500;  // 같은 공 재진입 대기(ms, 게임 시간) — 무한 반복 방지
const PORTAL_MAX = 5;          // 공 하나가 경기 중 쓸 수 있는 최대 포털 횟수
const FLOW_BAND = 320;         // 결승 입구 위 이 높이 안의 공은 휴면 금지 (흐름 유지)
const QUEUE_TOP = 2550 + MAP_EXT + MAP_DY; // 이 아래(맵 하단~결승 깔때기)는 결승 대기 줄이 생기는 구역: 휴면 허용, 개별 끼임 복구는 줄이 멈췄을 때만
const LABEL_FONT_SIZE = 16;
const LABEL_FONT_FAMILY = 'Malgun Gothic, sans-serif';
const LABEL_POOL = 40;         // 이름표는 화면에 보이는 공에만, 최대 40개를 돌려 씀

// 결승 회전 막대: 왼쪽 경사 쪽 고정 축에서 한쪽 끝을 축으로 360° 연속 회전 (배치·각도는 maps.ts finishFlipperMount/finishFlipperAngle)

// ───── 출발 분산 구역·결승 입구 배치 (게임 씬과 맵 미리보기가 같은 함수 사용 → 배치 일치) ─────
type LayoutRect = (x: number, y: number, w: number, h: number, deg: number, kind: 'plate' | 'wall') => void;
type LayoutWallRotor = (x: number, y: number, inward: WallRotorDirection) => void;
function layoutWallRotors(y: number, rotor: LayoutWallRotor): void {
  const left = WALL + WALL_ROTOR.inset;
  rotor(left, y, 1);
  rotor(W - left, y, -1);
}

/** 출발 공간 아래 분산 구역: 엇갈린 핀 + 벽 쪽 회전체 */
function layoutStartSpread(rotor: LayoutWallRotor, pin: (x: number, y: number) => void): void {
  let row = 0;
  for (let y = START_BOTTOM + 50; y < MAP_DY + 380; y += 84, row++) {
    if (row % 2 === 0) layoutWallRotors(y - 42, rotor);
    for (let x = WALL + 46 + (row % 2 ? 32 : 0); x < W - WALL - 30; x += 64) pin(x, y);
  }
}
/** 결승: 45° V자 깔때기 + 세로 통로 + 왼쪽 경사에 고정된 한쪽 끝 회전 날개 */
function layoutFinishGate(rect: LayoutRect, flipper: (x: number, y: number, railX: number, railY: number, len: number, thick: number) => void): void {
  const half = W / 2 - FIN_GAP / 2 - WALL;
  const len = half / Math.cos((FIN_DEG * Math.PI) / 180);
  const cy = (FIN_TOP + FIN_GATE_Y) / 2;
  rect(WALL + half / 2 - 2, cy, len + 8, 18, FIN_DEG, 'plate');
  rect(W - WALL - half / 2 + 2, cy, len + 8, 18, -FIN_DEG, 'plate');
  // 세로 통로: 입구를 지난 공만 판정선에 닿음 (통로 바깥은 깔때기 아래라 공이 갈 수 없음)
  const chuteH = FINISH_Y + 70 - (FIN_GATE_Y - 6);
  rect(W / 2 - FIN_GAP / 2 - 7, FIN_GATE_Y - 6 + chuteH / 2, 14, chuteH, 0, 'wall');
  rect(W / 2 + FIN_GAP / 2 + 7, FIN_GATE_Y - 6 + chuteH / 2, 14, chuteH, 0, 'wall');
  // 왼쪽 경사판에 브래킷으로 연결된 고정 축을 중심으로 청록색 막대가 360° 연속 회전
  const mount = finishFlipperMount(W, FIN_GAP, FIN_GATE_Y, FIN_DEG);
  flipper(mount.x, mount.y, mount.railX, mount.railY, mount.len, mount.thick);
}

// ───── 맵 미리보기 (물리 없음, 설정 화면 SVG 용) ─────
export type PreviewShape =
  | { k: 'rect'; x: number; y: number; w: number; h: number; deg: number; color: number }
  | { k: 'pin'; x: number; y: number; r: number; color: number }
  | { k: 'bumper'; x: number; y: number; r: number }
  | { k: 'rotor'; x: number; y: number; len: number; arms: number; thick: number }
  | { k: 'flipper'; x: number; y: number; railX: number; railY: number; len: number; thick: number; angle: number }
  | { k: 'portal'; ax: number; ay: number; bx: number; by: number; color: number };
export interface PinballPreview { W: number; H: number; startBottom: number; finTop: number; gateY: number; finishY: number; finGap: number; theme: MapTheme; shapes: PreviewShape[] }
/** 실제 경기와 같은 배치 함수(layoutStartSpread·layoutFinishGate·buildPinballMap)를 기록용 API로 실행. 랜덤 맵은 seed 에 따라 달라짐 */
export function pinballPreview(mapId: MapId, seed = 1): PinballPreview {
  const theme = mapInfo(mapId).theme;
  const shapes: PreviewShape[] = [];
  const rect = (x: number, y: number, w: number, h: number, deg: number, color: number) => { shapes.push({ k: 'rect', x, y, w, h, deg, color }); };
  const rotor = (x: number, y: number, len: number, _o: number, arms = 1, thick = 16) => { shapes.push({ k: 'rotor', x, y, len, arms, thick }); };
  const wallRotor: LayoutWallRotor = (x, y, inward) => rotor(x, y, WALL_ROTOR.length, inward, 1, WALL_ROTOR.thickness);
  const flipper = (x: number, y: number, railX: number, railY: number, len: number, thick: number) => { shapes.push({ k: 'flipper', x, y, railX, railY, len, thick, angle: finishFlipperAngle(0) }); };
  rect(WALL / 2, H / 2, WALL, H, 0, theme.wall);
  rect(W - WALL / 2, H / 2, WALL, H, 0, theme.wall);
  rect(W / 2, H - WALL / 2, W, WALL, 0, theme.wall);
  layoutStartSpread(wallRotor, (x, y) => { shapes.push({ k: 'pin', x, y, r: PIN_R, color: theme.pin }); });
  layoutWallRotors(FIN_TOP - 42, wallRotor);
  layoutFinishGate((x, y, w, h, deg, kind) => rect(x, y, w, h, deg, theme[kind]), flipper);
  const dy = MAP_DY;
  buildPinballMap(mapId, {
    W, H: H - dy, WALL, FINISH_Y: LOGICAL_FINISH, rng: new Rng((seed ^ 0x9e3779b9) >>> 0),
    rect: (x, y, w, h, deg, color) => rect(x, y + dy, w, h, deg, color ?? theme.plate),
    pin: (x, y, r = PIN_R) => { shapes.push({ k: 'pin', x, y: y + dy, r, color: theme.pin }); },
    bumper: (x, y, r = 18) => { shapes.push({ k: 'bumper', x, y: y + dy, r }); },
    wallRotor: (x, y, inward) => wallRotor(x, y + dy, inward),
    rotor: (x, y, len, o, arms, thick) => rotor(x, y + dy, len, o, arms, thick),
    portal: (ax, ay, bx, by, color) => { shapes.push({ k: 'portal', ax, ay: ay + dy, bx, by: by + dy, color }); },
  });
  return { W, H, startBottom: START_BOTTOM, finTop: FIN_TOP, gateY: FIN_GATE_Y, finishY: FINISH_Y, finGap: FIN_GAP, theme, shapes };
}

interface MatterBall extends Phaser.GameObjects.Image {
  body: MatterJS.BodyType;
  setVelocity(x: number, y?: number): this;
}

interface BallState {
  spec: BallSpec;
  readonly displayIndex: number;
  labelHalfWidth: number;
  verticalAnchor?: { y: number; t: number };
  go: MatterBall;
  prevY: number;
  anchor: { x: number; y: number; t: number }; // 끼임 판단 기준점
  record: BallRecord;
  portalReadyAt: number;
  wallRotorReadyAt: number;
  removed: boolean;            // 완주 후 물리 바디 제거됨
  skill: SkillState;           // 구슬 고유 스킬 (경기 중 고정)
}

interface WallRotor { x: number; y: number; inward: WallRotorDirection; view: Phaser.GameObjects.Container }
interface Rotor { body: MatterJS.BodyType; omega: number; view: Phaser.GameObjects.Container }
interface Portal { ax: number; ay: number; bx: number; by: number; color: number }

export interface PinballHooks {
  onFinish(rec: BallRecord, all: BallRecord[]): void;
  onCue?(cue: 'pin' | 'bumper' | 'rotor' | 'charge' | 'blast' | 'hole' | 'wind' | 'final'): void;
  onSlowMotion?(active: boolean): void;
  onTick(s: { t: number; finished: number; unstuck: number; portals: number }): void;
  onAllFinished(all: BallRecord[]): void;
}

export class PinballScene extends Phaser.Scene {
  private specs: BallSpec[];
  private readonly startTop: number;
  private hooks: PinballHooks;
  private rng: Rng;
  private balls: BallState[] = [];
  private racing: BallState[] = []; // Stable iteration order, without already finished balls.
  private running = false;
  private elapsed = 0;           // 출발 후 경과(ms, 고정 스텝 누적)
  private finishedCount = 0;
  private unstuck = 0;
  private tickTimer = 0;
  private started = false;
  private speed = 1;             // 배속 1·2·3
  private acc = 0;               // 실시간 누적(ms) × 배속
  private mapId: MapId;
  private theme: MapTheme;
  private mapRng: Rng;
  private rotors: Rotor[] = [];
  private readonly wallRotors: WallRotor[] = [];
  private readonly wallRotorBuckets = new Map<number, WallRotor[]>();
  private finishFlipper: { x: number; y: number; len: number; sweep: number; body: MatterJS.BodyType; view: Phaser.GameObjects.Container } | null = null;
  private portals: Portal[] = [];
  private speedCap = 0;
  private portalUses = 0;
  private readonly pinLayers = new Map<number, Phaser.GameObjects.Graphics>();
  private readonly pinViews: Phaser.GameObjects.Image[] = [];
  private phys: ReturnType<typeof mapPhysics>;
  private effects?: Phaser.GameObjects.Graphics;
  private impacts: { x: number; y: number; tint: number; kind: string; time: number }[] = [];
  private labels: { text: Phaser.GameObjects.Text; owner: number }[] = [];
  private lastFinishPass = 0;
  private seed: number;
  private hazards!: PinballEvents;
  private skillSys!: PinballSkills; // 구슬 고유 스킬 5종 // 랜덤 방해 이벤트 (활성 최대 1개)
  private gate!: GateBurst;         // 결승 입구 역전 충격파 (결승 입구 전용)

  private slowUntil = 0;
  private readonly winMode: 'first' | 'last';

  constructor(specs: BallSpec[], seed: number, hooks: PinballHooks, followMode: 'first' | 'last', mapId: MapId = 'basic') {
    super('pinball');
    this.specs = specs;
    this.winMode = followMode;
    // 추가 출발 행은 위로 배치해 기존 장애물 좌표와 앞줄의 간격을 유지한다.
    const extraRows = Math.max(0, Math.ceil(specs.length / START_COLS) - START_ROWS);
    this.startTop = -extraRows * START_ROW_GAP;
    this.hooks = hooks;
    this.rng = new Rng(seed);
    this.seed = seed;
    this.mapRng = new Rng((seed ^ 0x9e3779b9) >>> 0); // 랜덤 맵 배치 전용 (공 출발 배치 난수와 분리)
    this.mapId = mapId;
    this.theme = mapInfo(mapId).theme;
    this.phys = mapPhysics(mapId);
  }

  private reducedMotion = false;
  private nextChime = 0;
  private lastGroup = false;
  private middle?: BallState;
  private nextFocusCheck = 0;

  preload(): void {
    this.load.image('pb-art', assetUrl('pinball/' + this.mapId + '.webp'));
    this.load.image('pb-cap', assetUrl('pinball/cap.webp'));
  }

  create(): void {
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // 자동 물리 업데이트를 끄고 update()에서 고정 간격 스텝을 직접 실행 (배속 = 프레임당 스텝 수)
    this.matter.world.autoUpdate = false;
    this.cameras.main.setBounds(0, this.startTop, W, H - this.startTop).setBackgroundColor(`#${this.theme.bgBottom.toString(16).padStart(6, '0')}`);
    this.matter.world.setGravity(0, 0); // 출발 전에는 중력 0 (공 정지 대기)
    this.drawBackdrop();
    this.buildMap();
    this.spawnBalls();
    this.racing = this.balls.slice();
    if (this.specs.length <= 120 && !this.reducedMotion) {
      this.effects = this.add.graphics().setDepth(4);
      const colors = new Map(this.balls.map(b => [b.go.body.id, b.spec.color]));
      this.matter.world.on('collisionstart', (event: Phaser.Physics.Matter.Events.CollisionStartEvent) => {
        if (!this.running) return;
        for (const { bodyA, bodyB, collision } of event.pairs) {
          if (this.impacts.length >= 12) break;
          const ball = colors.has(bodyA.id) ? bodyA : bodyB;
          const tint = colors.get(ball.id);
          if (tint === undefined || (colors.has(bodyA.id) && colors.has(bodyB.id))) continue;
          const obstacle = ball === bodyA ? bodyB : bodyA;
          if (obstacle.isSensor) continue;
          const kind = obstacle.label;
          const { x, y } = ball.position;
          const top = this.cameras.main.scrollY;
          if (y < top || y > top + PB_VIEW_H) continue;
          const normal = collision.normal;
          const speed = Math.abs(ball.velocity.x * normal.x + ball.velocity.y * normal.y);
          if (speed < 4) continue;
          if (this.time.now >= this.nextChime && (kind === 'pin' || kind === 'rotor' || kind === 'bumper')) {
            this.hooks.onCue?.(kind);
            this.nextChime = this.time.now + (kind === 'pin' ? 185 : 260);
          }
          const side = ball === bodyA ? -BALL_R : BALL_R;
          this.impacts.push({ x: x + side * normal.x, y: y + side * normal.y, tint, kind, time: this.time.now });
        }
      });
    }
    this.initEvents();
    this.skillSys = new PinballSkills({ scene: this, balls: this.balls, seed: this.seed, H, R: BALL_R, noSkillY: FIN_TOP - 60, rewindMaxY: FIN_TOP - 700, viewH: PB_VIEW_H });
    // 결승 입구 역전 이벤트(폭발·블랙홀·상승 바람): 전용 난수(기존 경기·이벤트 난수 흐름과 분리)
    // 블랙홀 이동 위치: 맵 중간 높이 (랜덤 방해 이벤트 구역의 가운데 ±250px), 구조물 판정은 랜덤 이벤트와 같은 배치 데이터 사용
    const qa = import.meta.env.DEV ? new URLSearchParams(location.search).get('pbgate') : null; // QA(개발 전용): off=대조군, blast|hole|wind=종류 고정
    const midY = (START_BOTTOM + 330 + QUEUE_TOP - 120) / 2;
    this.gate = new GateBurst({
      scene: this, rng: new Rng((this.seed ^ 0x2545f491) >>> 0), balls: this.balls, W, WALL, R: BALL_R, gateY: FIN_GATE_Y, gap: FIN_GAP,
      viewW: PB_VIEW_W, viewH: PB_VIEW_H, midY: [midY - 250, midY + 250],
      wake: (b) => wake(b.go.body),
      isFree: (x, y, r) => this.hazards.isFree(x, y, r),
      teleport: (b, x, y, color) => {
        const ball = b as unknown as BallState;
        const moved = this.teleport(ball, { ax: b.go.x, ay: b.go.y, bx: x, by: y, color }, false, false);
        if (moved) this.focusHole(ball);
        return moved;
      },
      onCue: this.hooks.onCue,
      dry: qa === 'off', force: qa === 'blast' || qa === 'hole' || qa === 'wind' ? qa : null,
    });
    if (import.meta.env.DEV && new URLSearchParams(location.search).get('pbev')) (window as unknown as { __pbSkills?: unknown }).__pbSkills = this.skillSys;
    if (import.meta.env.DEV && new URLSearchParams(location.search).get('pbev')) (window as unknown as { __pbGate?: unknown }).__pbGate = this.gate;
  }

  /** 랜덤 방해 이벤트 준비: 맵 배치 데이터(미리보기와 동일)로 안전 위치 판정, 전용 난수(기존 경기 난수 흐름과 분리) */
  private initEvents(): void {
    // QA용(개발 환경 전용): ?pbev=종류 → 해당 이벤트만 3초부터 발생, ?pbev=auto → 정상 발생 + 확인용 노출
    const q = import.meta.env.DEV ? new URLSearchParams(location.search).get('pbev') : null; // 개발 서버에서만 (운영 빌드에서는 제거)
    const forced = EVENT_KINDS.includes(q as EventKind) ? (q as EventKind) : null;
    this.hazards = new PinballEvents({
      scene: this, M, rng: new Rng((this.seed ^ 0x5bd1e995) >>> 0), balls: this.balls,
      obstacles: pinballPreview(this.mapId, this.seed).shapes.slice(3), // 바깥 벽 3개 제외
      W, WALL, R: BALL_R, yMin: START_BOTTOM + 330, yMax: QUEUE_TOP - 120, viewW: PB_VIEW_W, // 출발 분산 구역 아래 ~ 결승 대기 구역 위
      wake: (b) => wake(b.go.body),
      shielded: (b, now) => this.skillSys.shielded(b as unknown as BallState, now),
      teleport: (b, ax, ay, bx, by, color) => this.teleport(b as unknown as BallState, { ax, ay, bx, by, color }, false),
      hasCompletedGateBlast: () => this.gate?.hasCompletedBlast ?? false,
    }, MAP_EVENTS[this.mapId], forced);
    if (q) (window as unknown as { __pbEvents?: unknown; __pbScene?: unknown }).__pbEvents = this.hazards;
    if (q) (window as unknown as { __pbScene?: unknown }).__pbScene = this;
  }

  // ───────────── 맵 ─────────────
  private drawBackdrop(): void {
    drawArena(this, this.mapId, this.startTop, FINISH_Y, FIN_GAP);
  }

  private staticRect(x: number, y: number, w: number, h: number, angleDeg: number, color: number, restitution = this.phys.plate, noStatic = this.phys.staticFriction0): void {
    const r = this.add.rectangle(x, y, w, h, color).setStrokeStyle(2, this.theme.stroke);
    const go = this.matter.add.gameObject(r, { isStatic: true, restitution, friction: 0.01, ...(noStatic ? { frictionStatic: 0 } : {}) }) as unknown as Phaser.GameObjects.Rectangle;
    go.setRotation(Phaser.Math.DegToRad(angleDeg));
  }

  /** 출발 공간 아래 분산 구역 → 동시에 떨어진 공이 맵 전체 폭으로 퍼짐 */
  private buildStartSpread(): void {
    layoutStartSpread((x, y, inward) => this.addWallRotor(x, y, inward), (x, y) => this.addPin(x, y, PIN_R, this.phys.pin));
  }

  /** 결승: 회전축이 왼쪽 경사판에 실제로 고정된 단일 날개. 입구는 막지 않음. */
  private buildFinishGate(): void {
    layoutFinishGate((x, y, w, h, deg, kind) => this.staticRect(x, y, w, h, deg, this.theme[kind], 0.05, true),
      (x, y, railX, railY, len, thick) => this.addFinishFlipper(x, y, railX, railY, len, thick));
    this.add.text(W / 2, FIN_TOP - 30, '▼  FINISH GATE  ▼', { fontFamily: 'Arial Black, sans-serif', fontSize: '18px', color: '#ffdb85', stroke: '#151326', strokeThickness: 4 }).setOrigin(0.5).setDepth(1);
  }

  private addFinishFlipper(x: number, y: number, railX: number, railY: number, len: number, thick: number): void {
    const angle = finishFlipperAngle(0);
    const cx = x + Math.cos(angle) * len / 2;
    const cy = y + Math.sin(angle) * len / 2;
    // Matter 정적 바디의 중심을 매 스텝 회전 각도에 맞춰 계산 → 한쪽 끝이 (x, y)에 고정된 360° 회전 막대. 축은 고정 원형 바디
    const body = M.Bodies.rectangle(cx, cy, len, thick, { isStatic: true, isSensor: true, angle });
    this.matter.world.add(body);
    // 브래킷: 축과 왼쪽 경사판 연결 표시 (물리 없음, 공 뒤에 반투명)
    const joint = this.add.graphics().setDepth(0);
    joint.lineStyle(7, this.theme.wall, 0.55).lineBetween(railX, railY, x, y);
    joint.lineStyle(2, this.theme.stroke, 0.55).lineBetween(railX, railY, x, y);
    joint.fillStyle(this.theme.accent, 0.4).fillCircle(railX, railY, 7);
    const view = this.add.container(x, y).setDepth(3);
    const paddle = this.add.graphics();
    blade(paddle, len, thick, true);
    hub(paddle, 12, true);
    view.add(paddle);
    view.setRotation(angle);
    this.finishFlipper = { x, y, len, sweep: Math.hypot(len, thick / 2), body: body as MatterJS.BodyType, view };
  }

  private pinLayer(y: number) {
    const top = Math.floor(y / PIN_LAYER_HEIGHT) * PIN_LAYER_HEIGHT - PIN_LAYER_PADDING;
    let graphics = this.pinLayers.get(top);
    if (!graphics) {
      graphics = this.add.graphics();
      this.pinLayers.set(top, graphics);
    }
    return { graphics, localY: y - top };
  }

  private addPin(x: number, y: number, r: number, restitution: number): void {
    this.matter.add.circle(x, y, r, { label: 'pin', isStatic: true, restitution, friction: 0.01, ...(this.phys.staticFriction0 ? { frictionStatic: 0 } : {}) });
    const { graphics, localY } = this.pinLayer(y);
    stud(graphics, x, localY, r);
  }

  private buildMap(): void {
    // 좌우 벽 + 바닥 (모든 맵 공통)
    const wallHeight = H - this.startTop;
    const wallCenter = this.startTop + wallHeight / 2;
    this.staticRect(WALL / 2, wallCenter, WALL, wallHeight, 0, this.theme.wall);
    this.staticRect(W - WALL / 2, wallCenter, WALL, wallHeight, 0, this.theme.wall);
    this.staticRect(W / 2, H - WALL / 2, W, WALL, 0, this.theme.wall);
    this.buildStartSpread();
    this.buildFinishGate();
    layoutWallRotors(FIN_TOP - 42, (x, y, inward) => this.addWallRotor(x, y, inward));
    const t = this.theme;
    const dy = MAP_DY; // 맵 좌표 → 실제 좌표
    const api: MapApi = {
      W, H: H - dy, WALL, FINISH_Y: LOGICAL_FINISH, rng: this.mapRng,
      rect: (x, y, w, h, deg, color) => this.staticRect(x, y + dy, w, h, deg, color ?? t.plate),
      pin: (x, y, r = PIN_R) => this.addPin(x, y + dy, r, this.phys.pin),
      bumper: (x, y, r = 18) => {
        // 탄성 범퍼: 반발 1.1 → 0.75로 낮춰 과도한 튕김 완화
        this.matter.add.circle(x, y + dy, r, { label: 'bumper', isStatic: true, restitution: 0.75, friction: 0 });
        const { graphics, localY } = this.pinLayer(y + dy);
        if (this.textures.exists('pb-cap')) {
          this.add.image(x, y + dy, 'pb-cap').setDisplaySize(2 * r, 2 * r).setDepth(1.1);
        } else stud(graphics, x, localY, r, true);
      },
      wallRotor: (x, y, inward) => this.addWallRotor(x, y + dy, inward),
      rotor: (x, y, len, omega, arms = 1, thick = 16) => this.addRotor(x, y + dy, len, omega, arms, thick),
      portal: (ax, ay, bx, by, color) => this.addPortal({ ax, ay: ay + dy, bx, by: by + dy, color }),
    };
    this.speedCap = buildPinballMap(this.mapId, api).speedCap ?? 0;
    // 고정 핀과 범퍼는 정지 이미지로 만들어 화면에 걸친 구간만 그린다.
    for (const [top, graphics] of this.pinLayers) {
      const key = `pinball-pins-${top}`;
      graphics.generateTexture(key, W, PIN_LAYER_HEIGHT + 2 * PIN_LAYER_PADDING);
      this.pinViews.push(this.add.image(0, top, key).setOrigin(0).setDepth(1));
      graphics.destroy();
    }
    this.pinLayers.clear();
  }

  /** 벽을 향해 공을 끼우는 고체 판 대신, 닿을 때 안쪽으로만 미는 회전체. */
  private addWallRotor(x: number, y: number, inward: WallRotorDirection): void {
    const view = this.add.container(x, y).setDepth(2);
    view.add(this.add.rectangle(0, 0, WALL_ROTOR.length, WALL_ROTOR.thickness, this.theme.accent)
      .setStrokeStyle(2, this.theme.stroke));
    view.add(this.add.circle(0, 0, 5, this.theme.stroke));
    view.setRotation(wallRotorAngle(0, inward));
    const rotor = { x, y, inward, view };
    this.wallRotors.push(rotor);
    const bucket = Math.floor(y / WALL_ROTOR_BUCKET);
    const group = this.wallRotorBuckets.get(bucket);
    if (group) group.push(rotor);
    else this.wallRotorBuckets.set(bucket, [rotor]);
  }

  private deflectFromWall(b: BallState, x: number, y: number, cos: number, sin: number): void {
    const edge = WALL + WALL_ROTOR.inset + WALL_ROTOR_REACH;
    if ((x > edge && x < W - edge) || this.elapsed < b.wallRotorReadyAt) return;
    const first = Math.floor((y - WALL_ROTOR_REACH) / WALL_ROTOR_BUCKET);
    const last = Math.floor((y + WALL_ROTOR_REACH) / WALL_ROTOR_BUCKET);
    for (let i = first; i <= last; i++) {
      const group = this.wallRotorBuckets.get(i);
      if (!group) continue;
      for (const rotor of group) {
        if (!wallRotorContact(x - rotor.x, y - rotor.y, cos, sin * rotor.inward, BALL_R)) continue;
        wake(b.go.body);
        const { x: vx, y: vy } = b.go.body.velocity;
        b.go.setVelocity(rotor.inward * Math.max(4, rotor.inward * vx), Math.max(1.5, vy));
        b.wallRotorReadyAt = this.elapsed + WALL_ROTOR_COOLDOWN;
        return;
      }
    }
  }

  /** 회전 장애물: 실제 물리 바디(정적 + 매 스텝 각도·각속도 갱신 → 공을 실제로 밀어냄) */
  private addRotor(x: number, y: number, len: number, omega: number, arms: number, thick: number, restitution = this.phys.rotor): void {
    const parts = Array.from({ length: arms }, (_, i) => M.Bodies.rectangle(x, y, len, thick, { label: 'rotor', angle: (Math.PI * i) / arms }));
    const body = M.Body.create({ parts, isStatic: true, restitution, friction: 0.01, ...(this.phys.staticFriction0 ? { frictionStatic: 0 } : {}) });
    this.matter.world.add(body);
    const view = this.add.container(x, y).setDepth(2);
    for (let i = 0; i < arms; i++) {
      const arm = this.add.graphics().setRotation((Math.PI * i) / arms);
      blade(arm, len, thick);
      view.add(arm);
    }
    const center = this.add.graphics();
    hub(center, thick * 0.8);
    view.add(center);
    this.rotors.push({ body: body as unknown as MatterJS.BodyType, omega, view });
  }

  /** 포털 한 쌍: 입구(소용돌이) → 출구(고리). 입구 진입 판정은 simStep 에서 */
  private addPortal(p: Portal): void {
    this.portals.push(p);
    const animate = !this.reducedMotion;
    portalRing(this, p.ax, p.ay, PORTAL_R, p.color, true, animate);
    portalRing(this, p.bx, p.by, PORTAL_R, p.color, false, animate);
  }

  /** 순간이동: 출구 근처 빈자리(다른 공과 겹치지 않는 위치)에 놓고 안전한 속도로 시작 */
  private teleport(b: BallState, p: Portal, count = true, fx = true): boolean { // count=false: 랜덤 이벤트 이동 (포털 사용 횟수에 넣지 않음), fx=false: 효과는 호출 쪽에서 표시
    for (let k = 0; k < 6; k++) {
      const x = p.bx + this.rng.range(-14, 14), y = p.by + this.rng.range(-4, 6);
      if (this.balls.some((o) => o !== b && !o.removed && Math.abs(o.go.y - y) < 30 && Math.hypot(o.go.x - x, o.go.y - y) < BALL_R * 2 + 2)) continue;
      wake(b.go.body);
      M.Body.setPosition(b.go.body, { x, y });
      b.go.setVelocity(this.rng.range(-1, 1), 2);
      b.prevY = y;
      b.anchor = { x, y, t: this.elapsed };
      b.portalReadyAt = this.elapsed + PORTAL_COOLDOWN;
      if (count) { b.record.portals = (b.record.portals ?? 0) + 1; this.portalUses++; }
      if (fx && this.effects) { this.portalFx(p.ax, p.ay, p.color); this.portalFx(x, y, p.color); }
      return true;
    }
    return false; // 출구가 막혀 있으면 이번 스텝은 보류
  }

  private portalFx(x: number, y: number, color: number): void {
    const c = this.add.circle(x, y, 10).setStrokeStyle(4, color).setDepth(7);
    this.tweens.add({ targets: c, radius: 46, alpha: 0, duration: 450, onComplete: () => c.destroy() });
  }

  /** 공 색상을 텍스처 한 장에 담아 WebGL에서 묶어 그린다. */
  private createBallAtlas(): Phaser.Textures.CanvasTexture {
    const tile = 32;
    const cols = Math.min(this.specs.length, 40);
    const atlas = this.textures.createCanvas('pinball-balls', cols * tile, Math.ceil(this.specs.length / cols) * tile);
    if (!atlas) throw new Error('Pinball ball texture already exists');
    const ctx = atlas.context;
    // 한 번만 구슬 표면을 그려 모든 프레임에서 재사용한다.
    const shade = ctx.createRadialGradient(-4, -6, 1, 0, 0, BALL_R);
    shade.addColorStop(0, '#ffffff66');
    shade.addColorStop(0.48, '#ffffff00');
    shade.addColorStop(0.8, '#10073188');
    shade.addColorStop(1, '#09091acc');
    const rim = ctx.createLinearGradient(0, -13, 0, 13);
    rim.addColorStop(0, '#ffffff');
    rim.addColorStop(0.55, '#ffffff66');
    rim.addColorStop(1, '#dcf7ff');
    this.specs.forEach((spec, i) => {
      const x = (i % cols) * tile;
      const y = Math.floor(i / cols) * tile;
      ctx.save();
      ctx.translate(x + tile / 2, y + tile / 2);
      ctx.beginPath();
      ctx.arc(0, 0, BALL_R, 0, Math.PI * 2);
      ctx.fillStyle = `#${spec.color.toString(16).padStart(6, '0')}`;
      ctx.fill();
      ctx.fillStyle = shade;
      ctx.fill();
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0.4, 2.1);
      ctx.strokeStyle = '#ffffff99';
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-4, -6, 4.4, 2.2, -0.52, 0, Math.PI * 2);
      ctx.moveTo(5.3, -7);
      ctx.ellipse(4, -7, 1.3, 1.3, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffffed';
      ctx.fill();
      ctx.restore();
      atlas.add(spec.id, 0, x, y, tile, tile);
    });
    atlas.refresh();
    return atlas;
  }

  private shuffleSlots<T>(slots: T[]): void {
    for (let i = slots.length - 1; i > 0; i--) {
      const j = this.rng.int(i + 1);
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }
  }

  private spawnBalls(): void {
    const n = this.specs.length;
    const atlas = this.createBallAtlas();
    const cols = Math.min(n, START_COLS);
    const x0 = W / 2 - ((cols - 1) * START_COL_GAP) / 2;
    const measure = atlas.context;
    measure.font = `bold ${LABEL_FONT_SIZE}px ${LABEL_FONT_FAMILY}`;
    const order = this.specs.map((_, i) => i);
    // 스킬: 참가 순서 기준 배정(전용 난수) → 공 섞기와 무관. QA용(개발 전용) ?pbskill=종류 → 전부 같은 스킬
    const qs = import.meta.env.DEV ? new URLSearchParams(location.search).get('pbskill') : null;
    const skills = assignSkills(n, this.seed, SKILL_KINDS.includes(qs as SkillKind) ? (qs as SkillKind) : null);
    this.shuffleSlots(order);
    order.forEach((specIdx, slot) => {
      const spec = this.specs[specIdx];
      const c = slot % cols, r = Math.floor(slot / cols);
      const x = x0 + c * START_COL_GAP + this.rng.range(-0.5, 0.5);
      const y = this.startTop + START_FIRST_ROW + r * START_ROW_GAP + this.rng.range(-0.5, 0.5);
      const image = this.add.image(x, y, atlas, spec.id).setDepth(5);
      const go = this.matter.add.gameObject(image, {
        restitution: this.phys.ball, friction: 0.005, frictionStatic: 0, frictionAir: 0.004, density: 0.0015,
        shape: { type: 'circle', radius: BALL_R },
      }) as unknown as MatterBall;
      const label = ballLabel(spec);
      this.balls.push({
        spec, displayIndex: slot, labelHalfWidth: Math.ceil(measure.measureText(label).width / 2) + 8, go, prevY: y, anchor: { x, y, t: 0 }, portalReadyAt: 0, wallRotorReadyAt: 0, removed: false, skill: skills[specIdx],
        record: { id: spec.id, name: spec.name, ordinal: spec.ordinal, label, color: spec.color, finishTime: null, finishOrder: null, unstuckCount: 0, portals: 0 },
      });
    });
    // 이름표 풀 (공이 적으면 공마다 1개)
    for (let i = 0; i < Math.min(n, LABEL_POOL); i++) {
      this.labels.push({
        text: this.add.text(0, 0, '', {
          fontFamily: LABEL_FONT_FAMILY, fontSize: `${LABEL_FONT_SIZE}px`, color: '#ffffff', fontStyle: 'bold', stroke: '#080819', strokeThickness: 2,
          backgroundColor: '#080819da', padding: { x: 5, y: 2 },
        }).setOrigin(0.5, 1).setDepth(6).setVisible(false),
        owner: -1,
      });
    }
    this.cameras.main.scrollY = this.startTop;
  }

  /** 출발 전에 기존 슬롯을 섞어 현재 맵에 있는 공만 재배치한다. */
  shuffleStartingBalls(): void {
    if (this.started || this.balls.length < 2) return;
    const slots = this.balls.map(({ go }) => ({ x: go.x, y: go.y }));
    this.shuffleSlots(slots);
    if (slots.every((slot, i) => slot.x === this.balls[i].go.x && slot.y === this.balls[i].go.y)) {
      [slots[0], slots[1]] = [slots[1], slots[0]];
    }
    this.balls.forEach((ball, i) => {
      const slot = slots[i];
      M.Body.setPosition(ball.go.body, slot);
      ball.prevY = slot.y;
      ball.anchor = { ...slot, t: 0 };
    });
    if (!this.started) this.game.resume();
  }

  /** 출발: 모든 공을 동시에 물리 시뮬레이션에 투입 (시간차 없음) */
  startRace(): void {
    if (this.running) return;
    this.running = true;
    this.game.resume();
    this.started = true;
    this.matter.world.setGravity(0, 1);
    for (const b of this.balls) {
      b.go.setVelocity(this.rng.range(-0.6, 0.6), 0);
      b.anchor.t = 0;
    }
  }

  /** 배속 변경 (경기 중 언제든). 물리 간격은 그대로, 스텝 횟수만 변함 */
  setSpeed(v: number): void { this.speed = Math.max(1, Math.min(3, Math.round(v))); }

  private watched?: BallState;
  private marker?: Phaser.GameObjects.Arc;

  watchBall(id: string | null): void {
    if (!this.started) this.game.resume();
    this.watched = id ? this.balls.find(b => b.spec.id === id && !b.removed) : undefined;
    if (this.watched && !this.marker) {
      this.marker = this.add.circle(0, 0, BALL_R + 6).setStrokeStyle(3, 0xffe46b).setDepth(7);
    }
  }

  liveBalls() {
    const start = this.startTop + START_FIRST_ROW;
    return this.balls.map(({ record, go, removed }) => ({
      id: record.id, label: record.label, color: record.color, finishOrder: record.finishOrder,
      y: go.y, progress: removed ? 100 : !this.started ? 0 :
        Phaser.Math.Clamp(Math.floor((go.y - start) * 100 / (FINISH_Y - start)), 0, 99),
    }));
  }

  getRecords(): BallRecord[] { return this.balls.map((b) => ({ ...b.record })); }

  update(_time: number, delta: number): void {
    if (this.running) {
      // 실시간 × 배속만큼 고정 간격 물리 스텝 실행 → 게임 내 경과 시간 = 스텝 수 × 16.67ms
      // Only pace the existing fixed steps. Never change gravity, velocity or finish ordering.
      if (this.slowUntil > 0 && this.time.now >= this.slowUntil) this.endSlowMotion();
      this.acc += Math.min(delta, 100) * (this.slowUntil > 0 ? 0.32 : this.speed);
      const dense = this.balls.length - this.finishedCount > LARGE_FIELD_BALL_COUNT;
      const deadline = dense ? performance.now() + LARGE_FIELD_FRAME_BUDGET_MS[this.speed] : Infinity;
      let n = 0;
      while (this.acc >= STEP_MS && n < MAX_STEPS_PER_FRAME) {
        const slow = this.slowUntil > 0;
        this.simStep();
        this.acc -= STEP_MS;
        if (!slow && this.slowUntil > 0) break;
        n++;
        if (!this.running || (dense && performance.now() >= deadline)) break;
      }
      // 늦은 프레임의 정수 스텝을 버려도 고정 간격·충돌 판정은 그대로 유지된다.
      this.acc %= STEP_MS;
    }
    const top = this.cameras.main.scrollY - 250;
    const bottom = top + PB_VIEW_H + 500;
    for (const r of this.rotors) {
      const visible = r.view.y >= top && r.view.y <= bottom;
      if (visible !== r.view.visible) r.view.setVisible(visible);
      if (visible) r.view.setRotation(r.body.angle);
    }
    for (const r of this.wallRotors) {
      const visible = r.y >= top && r.y <= bottom;
      if (visible !== r.view.visible) r.view.setVisible(visible);
      if (visible) r.view.setRotation(wallRotorAngle(this.elapsed, r.inward));
    }
    if (this.finishFlipper) {
      this.finishFlipper.view.setRotation(this.finishFlipper.body.angle);
      this.finishFlipper.view.setAlpha(1);
    }
    this.hazards?.draw(this.elapsed);
    this.skillSys?.draw(this.elapsed);
    this.gate?.draw(this.elapsed);
    this.updateCamera(Math.min(delta, 100));
    this.updateBallDisplay();
    this.tickTimer -= delta;
    if (this.tickTimer <= 0) {
      this.tickTimer = this.balls.length - this.finishedCount > LARGE_FIELD_BALL_COUNT ? 180 : 120;
      this.hooks.onTick({ t: this.elapsed / 1000, finished: this.finishedCount, unstuck: this.unstuck, portals: this.portalUses });
    }
    // React owns all pre-race controls. Freeze only static frames and resume
    // on shuffle, tracking changes or launch. Keep visible portals animated.
    if (!this.started) {
      const bottom = this.cameras.main.scrollY + PB_VIEW_H + PORTAL_R + 10;
      if (this.reducedMotion || !this.portals.some(p => p.ay <= bottom || p.by <= bottom)) this.game.pause();
    }
  }

  /** 카메라 밖의 공은 렌더링만 생략하고, 보이는 미완주 공에 이름표를 배정한다. */
  private updateBallDisplay(): void {
    const cam = this.cameras.main;
    const top = cam.scrollY - 20, bottom = cam.scrollY + PB_VIEW_H + 20;
    for (const view of this.pinViews) {
      const visible = view.y <= bottom && view.y + view.height >= top;
      if (view.visible !== visible) view.setVisible(visible);
    }
    const fx = this.effects;
    let trails = 0;
    const labelLimit = this.balls.length - this.finishedCount > LARGE_FIELD_BALL_COUNT
      ? Math.min(16, this.labels.length) : this.labels.length;
    if (fx) {
      fx.clear();
      for (let j = this.impacts.length - 1; j >= 0; j--) {
        const hit = this.impacts[j];
        const t = (this.time.now - hit.time) / 190;
        if (t >= 1) { this.impacts.splice(j, 1); continue; }
        if (hit.kind === 'bumper') {
          fx.lineStyle(3, 0xff9d51, 1 - t).strokeCircle(hit.x, hit.y, 7 + 26 * t);
          fx.lineStyle(2, 0xffef9e, 1 - t).strokeCircle(hit.x, hit.y, 4 + 18 * t);
          continue;
        }
        if (hit.kind === 'pin') {
          fx.fillStyle(0xdffaff, 1 - t).fillCircle(hit.x, hit.y, 5 * (1 - t));
          fx.lineStyle(1, hit.tint, 1 - t).strokeCircle(hit.x, hit.y, 4 + 9 * t);
          continue;
        }
        const rotor = hit.kind === 'rotor';
        fx.lineStyle(2, rotor ? 0x64ffef : hit.tint, 0.8 * (1 - t)).strokeCircle(hit.x, hit.y, 5 + 17 * t);
        fx.lineStyle(2, 0xffffff, 1 - t);
        for (let n = 0; n < 4; n++) {
          const a = n * Math.PI / 2 + 0.55 + (rotor ? t : 0);
          const r = 9 + t * 18;
          fx.lineBetween(hit.x + r * Math.cos(a), hit.y + r * Math.sin(a),
            hit.x + (r + 6) * Math.cos(a), hit.y + (r + 6) * Math.sin(a));
        }
      }
    }
    const watched = this.watched;
    if (this.marker) {
      this.marker.setVisible(!!watched && !watched.removed);
      if (watched) this.marker.setPosition(watched.go.x, watched.go.y);
    }
    let k = 0;
    // Give the selected ball first choice of label space without reordering physics.
    for (let slot = watched ? -1 : 0; slot < this.racing.length; slot++) {
      const b = slot === -1 ? watched! : this.racing[slot];
      const i = b.displayIndex;
      if (slot >= 0 && b === watched) continue;
      if (b.removed) continue;
      const visible = b.go.y >= top && b.go.y <= bottom;
      if (b.go.visible !== visible) b.go.setVisible(visible);
      if (!visible) continue;
      if (fx && trails < 32) {
        const v = b.go.body.velocity;
        const speed = Math.hypot(v.x, v.y);
        if (speed > 3) {
          trails++;
          const scale = Math.min(5, 48 / speed);
          for (let n = 3; n > 0; n--) {
            const d = scale * n / 3;
            fx.fillStyle(b.spec.color, (4 - n) * 0.09)
              .fillCircle(b.go.x - v.x * d, b.go.y - v.y * d, BALL_R - n * 2);
          }
        }
      }
      if (k === labelLimit) continue;
      const x = Phaser.Math.Clamp(b.go.x, b.labelHalfWidth, W - b.labelHalfWidth);
      const y = b.go.y - BALL_R - 2;
      if (y - LABEL_FONT_SIZE - 10 < cam.scrollY || y > cam.scrollY + PB_VIEW_H) continue;
      let overlaps = false;
      for (let j = 0; j < k; j++) {
        const shown = this.labels[j];
        if (Math.abs(y - shown.text.y) < LABEL_FONT_SIZE + 11 &&
            Math.abs(x - shown.text.x) < b.labelHalfWidth + this.balls[shown.owner].labelHalfWidth) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;
      const L = this.labels[k++];
      if (L.owner !== i) { L.owner = i; L.text.setText(b.record.label); }
      L.text.setPosition(x, y);
      if (!L.text.visible) L.text.setVisible(true);
    }
    // Assigned labels always form a contiguous prefix.
    for (; k < this.labels.length && this.labels[k].owner !== -1; k++) {
      this.labels[k].text.setVisible(false);
      this.labels[k].owner = -1;
    }
  }

  private endSlowMotion(): void {
    this.slowUntil = -1;
    this.hooks.onSlowMotion?.(false);
  }

  /** 물리 1스텝 + 완주·끼임 판정 (모두 게임 내 경과 시간 기준) */
  private simStep(): void {
    // 회전체: 스텝마다 각도 갱신 + 각속도 반영(true) → 충돌 시 실제로 공을 밀어냄. 고정 스텝이라 배속과 무관하게 동일
    for (const r of this.rotors) M.Body.setAngle(r.body, r.body.angle + (r.omega * STEP_MS) / 1000, true);
    if (this.finishFlipper) {
      const f = this.finishFlipper;
      const previousAngle = f.body.angle;
      const angle = finishFlipperAngle(this.elapsed + STEP_MS); // 360도 연속 회전
      // 항상 센서: 벽을 관통하는 회전 물체의 강제 위치 보정 방지.
      M.Body.setAngle(f.body, angle, true);
      M.Body.setPosition(f.body, { x: f.x + Math.cos(angle) * f.len / 2, y: f.y + Math.sin(angle) * f.len / 2 }, true);
      // 물리 스텝 전에 접촉한 공을 직접 들어 올린다. 밀집 공도 매 스텝 힘을 받아 막대를 그냥 통과하지 않는다.
      if (this.running) for (const b of this.racing) {
        if (b.removed || b.go.y < f.y - f.sweep - 24 || b.go.y >= FIN_GATE_Y - BALL_R ||
            outsideFinishFunnel(b.go.x, b.go.y, W, FIN_GAP, FIN_GATE_Y, FIN_TOP)) continue;
        const kick = finishFlipVelocity(b.go.x, b.go.y, f.x, f.y, f.len, angle, previousAngle);
        if (!kick) continue;
        wake(b.go.body);
        const v = b.go.body.velocity;
        const inward = Math.abs(b.go.x - W/2) < 12 ? 0 : Math.sign(W/2-b.go.x) * kick.x;
        b.go.setVelocity(inward, Math.min(v.y, kick.y));
      }
    }
    this.matter.world.step(STEP_MS);
    if (this.speedCap) { // 신규 맵 전용 속도 상한: 회전체·범퍼에 맞아 벽을 뚫거나 튕겨 나가지 않게
      const speedCapSquared = this.speedCap ** 2;
      for (const b of this.racing) {
        if (b.removed) continue;
        const v = b.go.body.velocity;
        const speedSquared = v.x * v.x + v.y * v.y;
        if (speedSquared > speedCapSquared) {
          const scale = this.speedCap / Math.sqrt(speedSquared);
          b.go.setVelocity(v.x * scale, v.y * scale);
        }
      }
    }
    if (!this.running) return;
    const prevT = this.elapsed;
    this.elapsed += STEP_MS;
    this.hazards.tick(this.elapsed); // 랜덤 이벤트: 게임 시간 기준 발생·진행·종료
    this.skillSys.beginStep();
    const activeHazard = this.hazards.active;
    const crossed: BallState[] = [];
    const rotorAngle = wallRotorAngle(this.elapsed, 1);
    const rotorCos = Math.cos(rotorAngle), rotorSin = Math.sin(rotorAngle);
    const queueStalled = this.elapsed - this.lastFinishPass > 3000; // 결승 줄이 3초 이상 멈춤
    for (const b of this.racing) {
      if (b.removed) continue;
      if (outsideFinishFunnel(b.go.x, b.go.y, W, FIN_GAP, FIN_GATE_Y, FIN_TOP)) {
        this.recoverFinishBall(b);
        continue; // 복귀한 스텝에서는 완주 판정 금지
      }
      const { x, y } = b.go;
      this.deflectFromWall(b, x, y, rotorCos, rotorSin);
      // 휴면: 결승 대기 구역의 정지 더미만 (입구 바로 위 흐름 구간과 그 밖의 맵에서는 항상 깨어 있음)
      const ff = this.finishFlipper; // 회전 막대 반경 안 공은 휴면 금지 (정적 바디는 휴면 공을 깨우지 못해 막대가 공을 통과하는 것 방지)
      if (b.go.body.isSleeping && (y < QUEUE_TOP || y > FIN_GATE_Y - FLOW_BAND || (ff && Math.hypot(x - ff.x, y - ff.y) < ff.sweep + BALL_R + 6))) wake(b.go.body);
      if (this.slowUntil === 0 && y >= FINISH_Y - 53 && y < FINISH_Y &&
          Math.abs(x - W / 2) <= FIN_GAP / 2 && y > b.prevY &&
          (this.winMode === 'first' ? this.finishedCount === 0 : this.finishedCount === this.balls.length - 1) &&
          !this.reducedMotion) {
        this.slowUntil = this.time.now + 900;
        this.hooks.onSlowMotion?.(true);
      }
      // 결승선 통과: 이전·현재 위치 보간으로 통과 시각 계산
      if (b.record.finishTime === null && y >= FINISH_Y && Math.abs(x - W / 2) <= FIN_GAP / 2) { // 통로 안을 지난 공만 완주
        const k = b.prevY < FINISH_Y && y > b.prevY ? (FINISH_Y - b.prevY) / (y - b.prevY) : 1;
        b.record.finishTime = (prevT + (this.elapsed - prevT) * k) / 1000; // 내부 기록용
        crossed.push(b);
      }
      b.prevY = y;
      if (activeHazard) this.hazards.affect(b, this.elapsed); // 이벤트 범위 안의 미완주 공만 (범위 밖은 즉시 반환)
      this.skillSys.step(b, this.elapsed);  // 구슬 스킬 (쿨타임·결승 구역·휴면 판정 포함)
      // 포털 진입 (완주 전, 쿨타임·최대 횟수 제한)
      if (b.record.finishTime === null && this.portals.length && this.elapsed >= b.portalReadyAt && (b.record.portals ?? 0) < PORTAL_MAX) {
        const p = this.portals.find((q) => Math.abs(y - q.ay) < PORTAL_R && Math.hypot(x - q.ax, y - q.ay) < PORTAL_R);
        if (p && this.teleport(b, p)) continue;
      }
      // 끼임 감지·복구: 결승 깔때기 위쪽만. 결승 대기 구역에서는 줄이 멈췄을 때만 (줄 서서 기다리는 공은 건드리지 않음)
      if (b.record.finishTime === null && y < FIN_TOP - 40 && (y < QUEUE_TOP || queueStalled)) {
        const dx = x - b.anchor.x, dy = y - b.anchor.y;
        // A ball can oscillate sideways or slide very slowly without leaving a shelf.
        // Only check the last three above the queue, never bypass a finish obstacle.
        let stalled = false;
        if (this.racing.length <= 3 && y < QUEUE_TOP) {
          const anchor = b.verticalAnchor;
          if (!anchor || Math.abs(anchor.y - y) > 24) b.verticalAnchor = { y, t: this.elapsed };
          else stalled = this.elapsed - anchor.t >= 6000;
        } else b.verticalAnchor = undefined;
        if (!stalled && dx * dx + dy * dy > STUCK_MOVE_PX * STUCK_MOVE_PX) {
          b.anchor.x = x; b.anchor.y = y; b.anchor.t = this.elapsed;
        } else if (stalled || this.elapsed - b.anchor.t > STUCK_MS) {
          b.verticalAnchor = undefined;
          wake(b.go.body);
          // Repeated stalls get a bounded lift, never a free pass through the gate.
          const lift = NUDGE_SPEED + Math.min(3, b.record.unstuckCount) * 0.8;
          b.go.setVelocity(this.rng.range(-lift, lift), -lift * 0.7);
          b.record.unstuckCount++;
          this.unstuck++;
          b.anchor = { x, y, t: this.elapsed };
        }
      }
    }
    // 결승 입구 정체 해소: 입구 바로 위에 공이 있는데 0.9초 이상 아무도 못 지나가면 주변 공을 살짝 흔듦
    // 이벤트 연출 중 불필요한 흔들기만 생략. 입구에는 물리 장벽이 없어서 언제든 통과 가능.
    if (this.gate.suppressUnjam) this.stalledSince.delete(FIN_GATE_Y);
    else if (this.unjam(FIN_GATE_Y, () => true, this.lastFinishPass)) {
      for (const b of this.racing) if (!b.removed && b.go.y >= QUEUE_TOP) wake(b.go.body); // 휴면 안전장치: 대기 구역 전체 깨움
      this.lastFinishPass = this.elapsed;
    }
    this.gate.step(this.elapsed); // 결승 입구 밀집·정체 감지(주기적) → 충전 → 역전 이벤트
    // 같은 스텝에 통과한 공들: 공 고유 ID 번호 오름차순으로 도착 순서 부여 (일관·중복 없음)
    if (!crossed.length) return;
    if (this.slowUntil > 0) this.endSlowMotion();
    for (const b of orderSameStep(crossed.map((c) => ({ id: c.spec.id, b: c }))).map((x) => x.b)) {
      b.record.finishOrder = ++this.finishedCount;
      this.lastFinishPass = this.elapsed;
      // 완주한 공은 물리 바디 제거 (결승 구역에 쌓이지 않게)
      this.matter.world.remove(b.go.body);
      b.removed = true;
      if (this.watched === b) this.watched = undefined;
      this.tweens.add({ targets: b.go, alpha: 0, scale: 0.4, duration: 350 });
      this.hooks.onFinish({ ...b.record }, []);
    }
    // Compact only on a finish, retaining the original array for labels and official results.
    let write = 0;
    for (const ball of this.racing) if (!ball.removed) this.racing[write++] = ball;
    this.racing.length = write;
    if (!this.lastGroup && this.balls.length > 3 && this.finishedCount < this.balls.length &&
        this.balls.length - this.finishedCount <= 3) {
      this.lastGroup = true;
      if (this.winMode === 'last') this.hooks.onCue?.('final');
    }
    if (this.finishedCount === this.balls.length) { this.running = false; this.hazards.stop(); this.gate.stop(); this.hooks.onAllFinished(this.getRecords()); }
  }

  /** 드물게 경사판을 벗어난 공은 빈 공간에 복귀시켜 다시 낙하시킨다. 완주 처리는 하지 않는다. */
  private recoverFinishBall(b: BallState): void {
    const start = FIN_GATE_Y - 100;
    for (let y = start; y >= FIN_TOP - 360; y -= 30) {
      const half = Math.min(W / 2 - WALL - BALL_R - 2, FIN_GAP / 2 + FIN_GATE_Y - y - 36);
      for (let offset = 0; offset <= half; offset += 30) for (const sign of offset === 0 ? [1] : [-1, 1]) {
        const x = W / 2 + offset * sign;
        if (this.racing.some(o => o !== b && !o.removed && Math.hypot(o.go.x-x,o.go.y-y) < BALL_R*2+2)) continue;
        if (!this.hazards.isFree(x, y, BALL_R + 2)) continue;
        wake(b.go.body);
        M.Body.setPosition(b.go.body, { x, y });
        b.go.setVelocity(0, -1);
        b.prevY = y;
        b.anchor = { x, y, t: this.elapsed };
        return;
      }
    }
  }

  /** 입구 정체 판정·해소. pick: 해당 입구를 기다리는 공. 입구 위에 공이 없으면 판정 초기화 */
  private stalledSince = new Map<number, number>();
  private unjam(gateY: number, pick: (b: BallState) => boolean, lastPass: number): boolean {
    const near = (b: BallState) => { const dy = gateY - b.go.y; return Math.abs(b.go.x - W / 2) < 90 && dy > -6 && dy < 90; };
    // 입구 바로 위에 기다리는 공이 있는데 일정 시간 아무도 못 지나가면 정체 (떨리며 끼어 있는 공도 포함)
    const stalled = this.racing.some((b) => !b.removed && pick(b) && near(b));
    if (!stalled) { this.stalledSince.delete(gateY); return false; }
    const since = Math.max(this.stalledSince.get(gateY) ?? this.elapsed, lastPass);
    this.stalledSince.set(gateY, since);
    if (this.elapsed - since < GATE_IDLE_MS) return false;
    for (const b of this.racing) {
      if (b.removed || !pick(b)) continue;
      const dy = gateY - b.go.y;
      if (Math.abs(b.go.x - W / 2) < 130 && dy > -6 && dy < 130) { wake(b.go.body); b.go.setVelocity(this.rng.range(-2.5, 2.5), -3); }
    }
    this.unstuck++;
    this.stalledSince.delete(gateY);
    return true;
  }

  // 방송 중계 카메라: 물리/난수에는 영향을 주지 않는 실시간 연출.
  private camClock = 0;
  private camEvent: BallState | null = null;
  private camEventKind: 'hole' | 'lift' | null = null;
  private camEventHold = 0;
  private camEventTravel = 0;
  private camSeenGate = -1;
  private camNormalStart = 0;

  private focusHole(ball: BallState): void {
    if (this.camEventKind === 'hole' && this.camEvent && !this.camEvent.removed) return;
    this.camEvent = ball;
    this.camEventKind = 'hole';
    this.camEventHold = 0;
    this.camEventTravel = 0;
  }

  private updateCamera(delta: number): void {
    if (!this.running && this.elapsed === 0) {
      this.cameras.main.scrollY = this.watched
        ? Phaser.Math.Clamp(this.watched.go.y - PB_VIEW_H / 2, this.startTop, H - PB_VIEW_H)
        : this.startTop;
      return;
    }
    this.camClock += delta;
    const cam = this.cameras.main;
    const clamp = (y: number) => Phaser.Math.Clamp(y, this.startTop, H - PB_VIEW_H);
    const finish = clamp(FINISH_Y - PB_VIEW_H * 0.72);
    const event = this.gate?.stats.events[this.gate.stats.events.length - 1];
    const trackLift = event && event.t !== this.camSeenGate && event.kind !== 'hole' &&
      this.elapsed - event.t < 1800 && this.camEventKind !== 'hole';
    let lead: BallState | undefined;
    let rear: BallState | undefined;
    let lifted: BallState | undefined;
    for (const b of this.racing) {
      if (b.removed) continue;
      const y = b.go.y;
      if (!lead || y > lead.go.y) lead = b;
      if (!rear || y <= rear.go.y) rear = b;
      if (trackLift && y > FIN_GATE_Y - 1000 && b.go.body.velocity.y < -3 && (!lifted || y > lifted.go.y)) lifted = b;
    }
    let target = finish;
    if (lead && rear) {
      const normal = this.finishedCount > 0 ? finish : clamp(lead.go.y - PB_VIEW_H * 0.58);
      if (event && lifted) {
        this.camSeenGate = event.t;
        this.camEvent = lifted;
        this.camEventKind = 'lift';
        this.camEventHold = this.camEventTravel = 0;
      }
      if (this.camEvent && !this.camEvent.removed) {
        target = clamp(this.camEvent.go.y - PB_VIEW_H * 0.5);
        this.camEventTravel += delta;
        if (Math.abs(target - cam.scrollY) < 140 || this.camEventTravel > 2500) this.camEventHold += delta;
        if (this.camEventHold >= (this.camEventKind === 'hole' ? 3000 : 2200)) {
          this.camEvent = null; this.camEventKind = null; this.camNormalStart = this.camClock;
        }
      } else {
        if (this.camEvent) { this.camNormalStart = this.camClock; }
        this.camEvent = null; this.camEventKind = null;
        const phase = (this.camClock - this.camNormalStart) % 11000;
        const remaining = this.balls.length - this.finishedCount;
        target = normal;
        if (this.finishedCount > 0 && remaining <= 3) {
          target = clamp(rear.go.y - PB_VIEW_H * 0.5);
        } else if (phase >= 7500) {
          let focus = rear;
          if (phase < 9500) {
            if (!this.middle || this.middle.removed || this.camClock >= this.nextFocusCheck) {
              const active = this.racing.slice().sort((a, b) => b.go.y - a.go.y);
              this.middle = active[Math.floor(remaining / 2)];
              this.nextFocusCheck = this.camClock + 350;
            }
            focus = this.middle;
          }
          const away = clamp(focus.go.y - PB_VIEW_H * 0.5);
          if (Math.abs(away - normal) > 420) target = away;
        }
      }
    } else { this.camEvent = null; this.camEventKind = null; }
    // Keep both edges in view outside the funnel. Manual tracking takes priority.
    const finalGroup = this.balls.length - this.finishedCount <= 3;
    if (finalGroup && rear && lead && !this.camEvent) {
      const span = lead.go.y - rear.go.y;
      if (span < 570) target = clamp((lead.go.y + rear.go.y) / 2 - PB_VIEW_H / 2);
      else if (this.winMode === 'last') target = clamp(rear.go.y - PB_VIEW_H / 2);
    }
    if (this.slowUntil > 0 || this.gate.state === 'charge') target = finish;
    if (!this.reducedMotion) {
      const zoom = this.watched || this.camEvent ? 1 : this.slowUntil > 0 ? 1.19 :
        finalGroup && rear && rear.go.y > FIN_TOP + 65 ? 1.12 : 1;
      cam.setZoom(cam.zoom + (zoom - cam.zoom) * (1 - Math.exp(-delta / 165)));
    }
    if (this.watched && !this.watched.removed) target = clamp(this.watched.go.y - PB_VIEW_H / 2);
    const step = (target - cam.scrollY) * (1 - Math.exp(-delta * 0.004));
    const cap = 2.5 * delta;
    cam.scrollY += Phaser.Math.Clamp(step, -cap, cap);
  }
}
