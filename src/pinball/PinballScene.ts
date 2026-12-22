import { raceBoard, type LiveBall } from './live';
import { assetUrl } from '../game/images';
import { blade, hub, stud } from './hardware';
import { drawArena } from './arena';
// 핀볼 레이스 공통 씬 (Phaser 3 내장 Matter.js 물리). 맵별 장애물은 maps.ts 에서 생성
// 구조: 넓은 출발 공간(동시 출발) → 분산 핀 → 맵(기존 좌표를 아래로 평행이동) → V자 깔때기·회전 막대 → 단일 결승 입구
import Phaser from 'phaser';
import { Rng } from '../game/rng';
import { type BallRecord, type BallSpec, ballLabel, orderSameStep } from './entries';
import { sheet, tricks, trickKick, type Trick, impulse, power, title, type Cast, type Power } from './memberPowers';
import { MAP_EXT, type MapApi, type MapId, type MapTheme, buildPinballMap, mapInfo, mapPhysics, finishFlipperMount, finishFlipperAngle, paddleHit, outsideFinishFunnel, WALL_ROTOR, type WallRotorDirection, wallRotorAngle, wallRotorContact } from './maps';

// Phaser 에 포함된 Matter.js (신규 라이브러리 아님)
const M = (Phaser.Physics.Matter as unknown as { Matter: { Events: { off(engine:MatterJS.Engine,names:string):void }; Body: typeof MatterJS.Body; Bodies: typeof MatterJS.Bodies; Sleeping: { set(b: MatterJS.BodyType, s: boolean): void } } }).Matter;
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
const FLOW_BAND = 320;         // 결승 입구 위 이 높이 안의 공은 휴면 금지 (흐름 유지)
const QUEUE_TOP = 2550 + MAP_EXT + MAP_DY; // 이 아래(맵 하단~결승 깔때기)는 결승 대기 줄이 생기는 구역: 휴면 허용, 개별 끼임 복구는 줄이 멈췄을 때만
const LABEL_FONT_SIZE = 16;
const LABEL_FONT_FAMILY = 'Malgun Gothic, sans-serif';
const LABEL_POOL = 40;         // 이름표는 화면에 보이는 공에만, 최대 40개를 돌려 씀

// 멤버 스킬·꾸로의 장난 발동 간격 (게임 시간 ms): 멤버마다 독립
const CAST_FIRST: [number, number] = [3000, 5000];   // 첫 발동
const CAST_CD: [number, number] = [8000, 12000];     // 이후 쿨타임
const CAST_PER_STEP = 2;                             // 한 물리 스텝에 동시에 시전하는 멤버 수 상한
const PRANK_FIRST: [number, number] = [5000, 7000];  // 꾸로의 장난 첫 발동
const PRANK_CD: [number, number] = [10000, 14000];   // 꾸로의 장난 이후 간격
const PRANK_GATE_CLEAR = 120;                        // 꾸로의 장난은 결승 입구 120px 위까지 (좁은 입구·통로 제외)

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
  if(mapId!=='basic') layoutStartSpread(wallRotor, (x, y) => { shapes.push({ k: 'pin', x, y, r: PIN_R, color: theme.pin }); });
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
  face?: Phaser.GameObjects.Image;
  prevY: number;
  anchor: { x: number; y: number; t: number }; // 끼임 판단 기준점
  record: BallRecord;
  prevX: number;
  wallRotorReadyAt: number;
  removed: boolean;            // 완주 후 물리 바디 제거됨
}

interface WallRotor { x: number; y: number; inward: WallRotorDirection; view: Phaser.GameObjects.Container }
interface Rotor { body: MatterJS.BodyType; omega: number; view: Phaser.GameObjects.Container }

export interface PinballHooks {
  onFinish(rec: BallRecord, all: BallRecord[]): void;
  onCast?(cast:Cast): void;
  onCue?(cue: 'pin' | 'bumper' | 'rotor' | 'final'): void;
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
  private speedCap = 0;
  private readonly pinLayers = new Map<number, Phaser.GameObjects.Graphics>();
  private readonly pinViews: Phaser.GameObjects.Image[] = [];
  private phys: ReturnType<typeof mapPhysics>;
  private effects?: Phaser.GameObjects.Graphics;
  private impacts: { x: number; y: number; tint: number; kind: string; time: number }[] = [];
  private labels: { text: Phaser.GameObjects.Text; owner: number; used: number }[] = [];
  private labelFrame = 0;
  private labelX = new Float64Array(LABEL_POOL);
  private labelY = new Float64Array(LABEL_POOL);
  private labelIds = new Int32Array(LABEL_POOL);
  private labelSlots = new Map<number, number>();
  private lastFinishPass = 0;
  private seed: number;
  // 멤버별 스킬: 멤버마다 독립 쿨타임 (게임 시간 ms). 발동 가능한 멤버의 공이 부딪히면 그 공이 시전
  private castReady = new Map<Power, number>();
  private contacts = new Map<Power, {caster:BallState; nx:number; ny:number; seen:number}>();
  private prankAt = 0;            // 꾸로의 장난 다음 발동 시각 (멤버 스킬과 독립)
  private secondTap?: {caster:BallState; time:number};
  private castRng!: Rng;
  private obstacles: PreviewShape[] = [];

  private slowUntil = 0;
  private readonly winMode: 'first' | 'last';

  constructor(specs: BallSpec[], seed: number, hooks: PinballHooks, followMode: 'first' | 'last', mapId: MapId = 'basic') {
    super('pinball');
    this.specs = specs;
    this.winMode = followMode;
    // 추가 출발 행은 위로 배치해 기존 장애물 좌표와 앞줄의 간격을 유지한다.
    const extraRows = Math.max(0, Math.ceil(specs.length / START_COLS) - START_ROWS);
    this.startTop = -extraRows * START_ROW_GAP;
    this.bands=new Uint16Array(Math.ceil((H-this.startTop)/32));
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
  // Camera-only median in 32px bands. No per-frame copy or sort of the race list.
  private readonly bands:Uint16Array;
  private middleRunner(){
    this.bands.fill(0);
    const band=(b:BallState)=>Math.max(0,Math.min(this.bands.length-1,Math.floor((b.go.y-this.startTop)/32)));
    for(const b of this.racing) this.bands[band(b)]++;
    let rank=Math.floor(this.racing.length/2);
    for(let i=this.bands.length-1;i>=0;i--){
      if(rank<this.bands[i]) return this.racing.find(b=>band(b)===i);
      rank-=this.bands[i];
    }
  }

  preload(): void {
    this.load.image('pb-subscriptions',sheet);
    this.load.image('pb-art', assetUrl('pinball/' + this.mapId + '.webp'));
    this.load.image('pb-cap', assetUrl('pinball/cap.webp'));
  }

  create(): void {
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // 자동 물리 업데이트를 끄고 update()에서 고정 간격 스텝을 직접 실행 (배속 = 프레임당 스텝 수)
    this.matter.world.autoUpdate = false;
    // This scene only consumes collisionStart. Avoid Phaser dispatching unused
    // per-body events for every resting contact. The solver still handles all pairs.
    M.Events.off(this.matter.world.engine, 'collisionActive collisionEnd');
    this.cameras.main.setBounds(0, this.startTop, W, H - this.startTop).setBackgroundColor(`#${this.theme.bgBottom.toString(16).padStart(6, '0')}`);
    this.matter.world.setGravity(0, 0); // 출발 전에는 중력 0 (공 정지 대기)
    this.drawBackdrop();
    if(this.mapId==='basic'){
      const marks=this.add.graphics().setDepth(-2);
      for(const side of [-1,1]){
        const color=side<0?0x51e8ff:0xff7fba;
        for(let i=0;i<4;i++){
          const x=400+side*(64+i*37), y=460+i*36;
          marks.lineStyle(7,color,.22+i*.14)
            .beginPath().moveTo(x-side*24,y).lineTo(x,y).lineTo(x,y-24).strokePath();
        }
      }
      this.add.text(400,360,'TWIN  RAILS',{fontFamily:'Arial, sans-serif',fontSize:'42px',
        fontStyle:'bold italic',color:'#b9c9ff',stroke:'#211248',strokeThickness:6})
        .setOrigin(.5).setAlpha(.52).setDepth(-1);
    }
    this.buildMap();
    this.spawnBalls();
    this.racing = this.balls.slice();
    const runners=new Map(this.balls.map(b=>[b.go.body.id,b]));
    this.matter.world.on('collisionstart',(event:Phaser.Physics.Matter.Events.CollisionStartEvent)=>{
      if(!this.running) return;
      for(const {bodyA,bodyB,collision} of event.pairs){
        if(bodyA.isSensor || bodyB.isSensor || bodyA.isStatic===bodyB.isStatic) continue;
        const caster=runners.get(bodyA.isStatic?bodyB.id:bodyA.id);
        if(!caster || caster.removed || caster.go.y>=FIN_TOP-80) continue;
        if(!caster.spec.member) continue; // 멤버 공만 스킬 (퍼스나콘 외형과 무관)
        const kind=power(caster.spec.member);
        const ready=this.castReady.get(kind);
        if(ready===undefined || this.elapsed<ready) continue;
        // 같은 멤버 공이 여럿 부딪히면 균등 추첨 (먼저 처리된 공에 치우치지 않게)
        const prev=this.contacts.get(kind), seen=(prev?.seen ?? 0)+1;
        if(prev) prev.seen=seen;
        if(this.castRng.int(seen)!==0) continue;
        const sign=collision.bodyA.id===caster.go.body.id?1:-1;
        this.contacts.set(kind,{caster,nx:sign*collision.normal.x,ny:sign*collision.normal.y,seen});
      }
    });
    if (this.specs.length <= 120 && !this.reducedMotion) {
      this.effects = this.add.graphics().setDepth(4);
      this.matter.world.on('collisionstart', (event: Phaser.Physics.Matter.Events.CollisionStartEvent) => {
        if (!this.running) return;
        for (const { bodyA, bodyB, collision } of event.pairs) {
          if (this.impacts.length >= 12) break;
          if(bodyA.isStatic===bodyB.isStatic) continue;
          const ball = bodyA.isStatic ? bodyB : bodyA;
          const tint = runners.get(ball.id)?.spec.color;
          if (tint === undefined) continue;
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
    this.castRng = new Rng(this.seed ^ 0x2545f491);
    // 참가 공의 멤버마다 첫 발동 3~5초, 꾸로의 장난은 7~9초 (공 순서 기준 → 같은 시드면 같은 결과)
    for(const b of this.balls){
      if(!b.spec.member) continue;
      const kind=power(b.spec.member);
      if(!this.castReady.has(kind)) this.castReady.set(kind,this.castRng.range(CAST_FIRST[0],CAST_FIRST[1]));
    }
    this.prankAt=this.castRng.range(PRANK_FIRST[0],PRANK_FIRST[1]);
    this.obstacles = pinballPreview(this.mapId,this.seed).shapes;
    if(import.meta.env.DEV && new URLSearchParams(location.search).has('pbev'))
      Object.assign(window,{__pbScene:this});
  }

  // The first prank is always the earthquake. After that, draw without replacement.
  private pranks:Trick[]=['quake'];
  private prank?:{kind:Trick; start:number; step:number; dir:number};
  private playPrank(){
    const prank=this.prank;
    if(!prank)return;
    const {kind,start,step,dir}=prank;
    const interval=kind==='clock'?115:kind==='wave'?180:250;
    if(this.elapsed-start<step*interval)return;
    const limit={quake:3,wave:2,clock:7,swap:1}[kind];
    const top=this.cameras.main.scrollY;
    let rings=0;
    for(const b of this.racing){
      if(b.removed || b.record.finishTime!==null || b.go.y>=FIN_GATE_Y-PRANK_GATE_CLEAR)continue;
      const v=b.go.body.velocity;
      const [vx,vy]=trickKick(kind,v.x,v.y,dir,this.castRng);
      wake(b.go.body);
      b.go.setVelocity(vx,vy);
      if(!step && rings<16 && b.go.y>=top && b.go.y<=top+PB_VIEW_H){
        this.pulse(b,tricks[kind].color);
        rings++;
      }
    }
    if(kind==='quake' && !this.reducedMotion)this.cameras.main.shake(120,.007);
    if(++prank.step>=limit)this.prank=undefined;
  }

  private castPower() {
    this.playPrank();
    if(this.secondTap && this.elapsed>=this.secondTap.time){
      const {caster}=this.secondTap;
      this.secondTap=undefined;
      if(!caster.removed && caster.go.y<FIN_TOP-80){
        wake(caster.go.body);
        caster.go.setVelocity(caster.go.x<W/2?9:-9,8);
        this.pulse(caster,0xffdf62);
      }
    }
    // 꾸로의 장난: 멤버 스킬과 별개의 독립 쿨타임 (진행 중인 장난이 끝난 뒤에만)
    // 장난이 닿을 공이 없으면(남은 공이 모두 결승 입구 앞) 발동·연출 없이 1초 뒤 다시 확인 → 반응 없는 장난 방지
    if(!this.prank && this.elapsed>=this.prankAt &&
       !this.racing.some(b=>!b.removed && b.record.finishTime===null && b.go.y<FIN_GATE_Y-PRANK_GATE_CLEAR)) this.prankAt=this.elapsed+1000;
    if(!this.prank && this.elapsed>=this.prankAt){
      this.prankAt=this.elapsed+this.castRng.range(PRANK_CD[0],PRANK_CD[1]);
      const trick=this.pranks.splice(this.castRng.int(this.pranks.length),1)[0];
      if(trick==='quake') this.pranks=['clock','swap','wave'];
      else if(!this.pranks.length) this.pranks=['quake'];
      this.prank={kind:trick,start:this.elapsed,step:0,dir:this.castRng.pick([-1,1])};
      this.hooks.onCast?.({power:'kkuro',title:'꾸로의 장난 · '+tricks[trick].name,trick,label:'',time:this.elapsed});
      this.playPrank();
    }
    // 멤버 스킬: 이번 스텝에 부딪힌 발동 가능 멤버 (한 스텝 최대 2명). 발동 가능해진 지 오래된 멤버부터 → 특정 멤버가 계속 밀리지 않음
    let casts=0;
    const waiting=[...this.contacts].sort((a,b)=>this.castReady.get(a[0])!-this.castReady.get(b[0])!);
    this.contacts.clear();
    for(const [kind,hit] of waiting){
      if(casts>=CAST_PER_STEP) break;
      if(hit.caster.removed || hit.caster.go.y>=FIN_TOP-80) continue;
      this.castReady.set(kind,this.elapsed+this.castRng.range(CAST_CD[0],CAST_CD[1]));
      this.castMember(kind,hit);
      casts++;
    }
  }

  private castMember(kind:Power, hit:{caster:BallState; nx:number; ny:number}) {
    const {caster}=hit;
    const snapshot=(b:BallState)=>({x:b.go.x,y:b.go.y,vx:b.go.body.velocity.x,vy:b.go.body.velocity.y});
    const self=snapshot(caster);
    if(kind==='nanwony') this.secondTap={caster,time:this.elapsed+350};
    const near:BallState[]=[];
    if(['yappu','moya','kimokdok','bomsei','kkuro'].includes(kind)){
      // Only keep the eight closest neighbours, without sorting the whole field.
      const distances:number[]=[];
      for(const b of this.racing){
        if(b===caster || b.removed || b.go.y>=FIN_TOP-80) continue;
        const dx=b.go.x-self.x,dy=b.go.y-self.y,dist=dx*dx+dy*dy;
        if(dist>=210*210 || (near.length===8 && dist>=distances[7])) continue;
        let i=near.length;
        while(i>0 && dist<distances[i-1]) i--;
        distances.splice(i,0,dist);
        near.splice(i,0,b);
        if(near.length>8){near.pop();distances.pop();}
      }
    }
    for(const b of [caster,...near]){
      const v=impulse(kind,self,b===caster?self:snapshot(b),hit,this.castRng);
      if(!v) continue;
      wake(b.go.body);
      b.go.setVelocity(v[0],v[1]);
      this.pulse(b,kind==='kkuro'?0xff84cc:0xffdb66);
    }
    this.hooks.onCast?.({power:kind,title:title(kind),label:caster.record.label,badge:caster.spec.badge,time:this.elapsed});
  }

  private pulse(b:BallState,color:number){
    if(this.reducedMotion) return;
    const ring=this.add.circle(b.go.x,b.go.y,15).setStrokeStyle(3,color).setDepth(7);
    this.tweens.add({targets:ring,scale:2.6,alpha:0,duration:480,onComplete:()=>ring.destroy()});
  }

  private clearSpot(x:number,y:number,r:number){
    return this.obstacles.every(o=>{
      if(o.k==='portal') return true;
      const dx=x-o.x,dy=y-o.y;
      if(o.k==='rect'){
        const a=o.deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
        return Math.abs(dx*c+dy*s)>o.w/2+r || Math.abs(dy*c-dx*s)>o.h/2+r;
      }
      return Math.hypot(dx,dy)>r+(o.k==='flipper'?o.len+o.thick/2:o.k==='rotor'?o.len/2+o.thick/2:o.r);
    });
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
    if(this.mapId!=='basic') this.buildStartSpread();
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
      portal: () => {},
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
    // Phaser 전역 TargetCamera는 generateTexture 때마다 renderList에 쌓고 장면 참조도 계속 들고 있어,
    // 그대로 두면 끝난 경기의 Game 전체가 남는다(다음 경기 도중 한꺼번에 해제되며 끊김). 굽기 직후 참조를 끊는다.
    const bakeCam = Phaser.GameObjects.Graphics.TargetCamera as unknown as Record<'scene' | 'sceneManager' | 'scaleManager' | 'cameraManager', unknown> & { renderList: unknown[] };
    bakeCam.renderList.length = 0;
    bakeCam.scene = bakeCam.sceneManager = bakeCam.scaleManager = bakeCam.cameraManager = null;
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

  private createBallAtlas(): Phaser.Textures.CanvasTexture {
    // One frame per icon, including when hundreds of balls share it.
    const frames = new Map(this.specs.map(b=>[b.badge?.toString() ?? b.id,b]));
    const resolution = this.specs.length<=12 ? 2 : 1;
    const tile = 32*resolution;
    const cols = Math.min(frames.size, 40);
    const atlas = this.textures.createCanvas('pinball-balls', cols * tile, Math.ceil(frames.size / cols) * tile);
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
    Array.from(frames.values()).forEach((spec, i) => {
      const x = (i % cols) * tile;
      const y = Math.floor(i / cols) * tile;
      ctx.save();
      ctx.translate(x + tile / 2, y + tile / 2);
      ctx.scale(resolution,resolution);
      ctx.beginPath();
      ctx.arc(0, 0, BALL_R, 0, Math.PI * 2);
      ctx.fillStyle = spec.badge !== undefined ? '#273451' : `#${spec.color.toString(16).padStart(6, '0')}`; // 퍼스나콘 공 바탕 (스킬과 무관)
      ctx.fill();
      ctx.fillStyle = shade;
      ctx.fill();
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.beginPath();
      if(spec.badge!==undefined && this.textures.exists('pb-subscriptions')){
        const source=this.textures.get('pb-subscriptions').getSourceImage() as HTMLImageElement;
        ctx.arc(0,0,BALL_R-1,0,2*Math.PI);
        ctx.clip();
        ctx.drawImage(source,spec.badge%12*36,Math.floor(spec.badge/12)*36,36,36,-12,-12,24,24);
        ctx.restore();
        atlas.add(spec.badge?.toString() ?? spec.id,0,x,y,tile,tile);
        return;
      }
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
      atlas.add(spec.badge?.toString() ?? spec.id, 0, x, y, tile, tile);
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
    const spacing = n<=8 ? 84 : n<=12 ? 58 : START_COL_GAP;
    const x0 = W / 2 - ((cols - 1) * spacing) / 2;
    const measure = atlas.context;
    measure.font = `bold ${LABEL_FONT_SIZE}px ${LABEL_FONT_FAMILY}`;
    const order = this.specs.map((_, i) => i);
    this.shuffleSlots(order);
    order.forEach((specIdx, slot) => {
      const spec = this.specs[specIdx];
      const c = slot % cols, r = Math.floor(slot / cols);
      const x = x0 + c * spacing + this.rng.range(-0.5, 0.5);
      const y = this.startTop + (n<=12 ? 118 : START_FIRST_ROW) + r * START_ROW_GAP + this.rng.range(-0.5, 0.5);
      const image = this.add.image(x, y, atlas, spec.badge?.toString() ?? spec.id).setDepth(5);
      const go = this.matter.add.gameObject(image, {
        restitution: this.phys.ball, friction: 0.005, frictionStatic: 0, frictionAir: 0.004, density: 0.0015,
        shape: { type: 'circle', radius: BALL_R },
      }) as unknown as MatterBall;
      // Keep the icon upright and separate from the rotating Matter body.
      const face=n<=12 ? this.add.image(x,y,atlas,spec.badge?.toString() ?? spec.id).setDepth(5) : undefined;
      if(face) go.setAlpha(0);
      const label = ballLabel(spec);
      this.balls.push({
        spec, face, displayIndex: slot, labelHalfWidth: Math.ceil(measure.measureText(label).width / 2) + 8, go, prevY: y, anchor: { x, y, t: 0 }, prevX: x, wallRotorReadyAt: 0, removed: false,
        record: { badge:spec.badge, id: spec.id, name: spec.name, ordinal: spec.ordinal, label, color: spec.color, finishTime: null, finishOrder: null, unstuckCount: 0, portals: 0 },
      });
    });
    // 이름표 풀 (공이 적으면 공마다 1개)
    for (let i = 0; i < Math.min(n, LABEL_POOL); i++) {
      this.labels.push({
        text: this.add.text(0, 0, '', {
          fontFamily: LABEL_FONT_FAMILY, fontSize: `${LABEL_FONT_SIZE}px`, color: '#ffffff', fontStyle: 'bold', stroke: '#080819', strokeThickness: 2,
          backgroundColor: '#080819da', padding: { x: 5, y: 2 },
        }).setOrigin(0.5, 1).setDepth(6).setVisible(false),
        owner: -1, used: 0,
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
      ball.prevX = slot.x;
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
      this.marker = this.add.circle(0, 0, this.specs.length<=12 ? 28 : BALL_R + 6).setStrokeStyle(3, 0xffe46b).setDepth(7);
    }
  }

  private finishedRows: LiveBall[] = [];

  liveBalls(ranked = false) {
    const start = this.startTop + (this.specs.length<=12 ? 118 : START_FIRST_ROW);
    const moving = this.racing.map(({ record, go }) => ({
      id: record.id, label: record.label, color: record.color, finishOrder: record.finishOrder,
      y: go.y, progress: !this.started ? 0 :
        Phaser.Math.Clamp(Math.floor((go.y - start) * 100 / (FINISH_Y - start)), 0, 99),
    }));
    return ranked || this.finishedRows.length ? raceBoard(moving, this.finishedRows, this.winMode) : moving;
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
    this.updateCamera(Math.min(delta, 100));
    this.updateBallDisplay();
    this.tickTimer -= delta;
    if (this.tickTimer <= 0) {
      this.tickTimer = this.balls.length - this.finishedCount > LARGE_FIELD_BALL_COUNT ? 180 : 120;
      this.hooks.onTick({ t: this.elapsed / 1000, finished: this.finishedCount, unstuck: this.unstuck, portals: 0 });
    }
    // React owns all pre-race controls. Freeze only static frames and resume
    // on shuffle, tracking changes or launch.
    if (!this.started) this.game.pause();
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
    const frame = ++this.labelFrame;
    let k = 0;
    // Give the selected ball first choice of label space without reordering physics.
    for (let slot = watched ? -1 : 0; slot < this.racing.length; slot++) {
      const b = slot === -1 ? watched! : this.racing[slot];
      const i = b.displayIndex;
      if (slot >= 0 && b === watched) continue;
      if (b.removed) continue;
      const visible = b.go.y >= top && b.go.y <= bottom;
      if (b.go.visible !== visible) b.go.setVisible(visible);
      let radius=BALL_R;
      if(b.face){
        b.face.setVisible(visible);
        if(visible){
          let diameter=this.specs.length<=4?48:this.specs.length<=8?42:36;
          for(const other of this.racing){
            if(other===b) continue;
            const dx=b.go.x-other.go.x,dy=b.go.y-other.go.y;
            if(Math.abs(dx)<diameter+1 && Math.abs(dy)<diameter+1)
              diameter=Math.min(diameter,Math.hypot(dx,dy)-1);
          }
          radius=Math.max(BALL_R,diameter/2);
          b.face.setPosition(b.go.x,b.go.y).setScale(radius/(BALL_R*2));
        }
      }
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
      const y = b.go.y - radius - 2;
      if (y - LABEL_FONT_SIZE - 10 < cam.scrollY || y > cam.scrollY + PB_VIEW_H) continue;
      let overlaps = false;
      for (let j = 0; j < k; j++) {
        if (Math.abs(y - this.labelY[j]) < LABEL_FONT_SIZE + 11 &&
            Math.abs(x - this.labelX[j]) < b.labelHalfWidth + this.balls[this.labelIds[j]].labelHalfWidth) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;
      this.labelX[k] = x;
      this.labelY[k] = y;
      this.labelIds[k++] = i;
      // Reserve all returning labels before reassigning any spare texture.
      const slotId = this.labelSlots.get(i);
      if (slotId !== undefined) this.labels[slotId].used = frame;
    }
    for (let j = 0; j < k; j++) {
      const id = this.labelIds[j];
      let slot = this.labelSlots.get(id);
      if (slot === undefined) {
        let oldest = frame;
        for (let n = 0; n < this.labels.length; n++) {
          if (this.labels[n].used < oldest) {
            slot = n;
            oldest = this.labels[n].used;
            if (!oldest) break;
          }
        }
        if (slot === undefined) continue;
        const label = this.labels[slot];
        this.labelSlots.delete(label.owner);
        this.labelSlots.set(id, slot);
        label.owner = id;
        label.used = frame;
        label.text.setText(this.balls[id].record.label);
      }
      const text = this.labels[slot].text;
      text.setPosition(this.labelX[j], this.labelY[j]);
      if (!text.visible) text.setVisible(true);
    }
    for (const label of this.labels) {
      if (label.used !== frame && label.text.visible) label.text.setVisible(false);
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
      const angle = finishFlipperAngle(this.elapsed + STEP_MS); // 360도 연속 회전
      // 항상 센서: 벽을 관통하는 회전 물체의 강제 위치 보정 방지.
      M.Body.setAngle(f.body, angle, true);
      M.Body.setPosition(f.body, { x: f.x + Math.cos(angle) * f.len / 2, y: f.y + Math.sin(angle) * f.len / 2 }, true);
    }
    this.matter.world.step(STEP_MS);
    const speedCapSquared = this.speedCap * this.speedCap;
    let waitingAtGate = false;
    if (!this.running) return;
    const prevT = this.elapsed;
    this.elapsed += STEP_MS;
    const crossed: BallState[] = [];
    const rotorAngle = wallRotorAngle(this.elapsed, 1);
    const rotorCos = Math.cos(rotorAngle), rotorSin = Math.sin(rotorAngle);
    const queueStalled = this.elapsed - this.lastFinishPass > 3000; // 결승 줄이 3초 이상 멈춤
    for (const b of this.racing) {
      if (b.removed) continue;
      const velocity = b.go.body.velocity;
      if (speedCapSquared) {
        const squared = velocity.x * velocity.x + velocity.y * velocity.y;
        if (squared > speedCapSquared) {
          const scale = this.speedCap / Math.sqrt(squared);
          b.go.setVelocity(velocity.x * scale, velocity.y * scale);
        }
      }
      const f=this.finishFlipper;
      if(f && b.prevY>=f.y-f.sweep-32 && b.prevY<FINISH_Y &&
        Math.abs(b.prevX-f.x)<f.sweep+32){
        const v=b.go.body.velocity;
        const hit=paddleHit(b.prevX,b.prevY,b.go.x,b.go.y,v.x,v.y,f.x,f.y,f.len,
          finishFlipperAngle(prevT),f.body.angle,BALL_R);
        if(hit){
          wake(b.go.body);
          // Keep contact inside the funnel even when the blade closes against the rail.
          const clearance=Math.max(0,Math.abs(hit.x-W/2)-FIN_GAP/2+BALL_R);
          const y=clearance>0?Math.min(hit.y,FIN_GATE_Y-clearance-14):hit.y;
          M.Body.setPosition(b.go.body,{x:hit.x,y});
          if(y<hit.y) b.go.setVelocity(Math.sign(W/2-hit.x)*7,-8);
          else b.go.setVelocity(hit.vx,hit.vy);
        }
      }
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
      b.prevX = x;
      b.prevY = y;
      if (y > FIN_GATE_Y - 90 && y < FIN_GATE_Y + 6 && Math.abs(x - W/2) < 90) waitingAtGate = true;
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
    if (this.unjam(waitingAtGate)) {
      for (const b of this.racing) if (!b.removed && b.go.y >= QUEUE_TOP) wake(b.go.body); // 휴면 안전장치: 대기 구역 전체 깨움
      this.lastFinishPass = this.elapsed;
    }
    this.castPower();
    // 같은 스텝에 통과한 공들: 공 고유 ID 번호 오름차순으로 도착 순서 부여 (일관·중복 없음)
    if (!crossed.length) return;
    if (this.slowUntil > 0) this.endSlowMotion();
    for (const b of orderSameStep(crossed.map((c) => ({ id: c.spec.id, b: c }))).map((x) => x.b)) {
      b.record.finishOrder = ++this.finishedCount;
      this.finishedRows.push({ id:b.record.id, label:b.record.label, color:b.record.color,
        finishOrder:b.record.finishOrder, progress:100, y:b.go.y });
      this.lastFinishPass = this.elapsed;
      // 완주한 공은 물리 바디 제거 (결승 구역에 쌓이지 않게)
      this.matter.world.remove(b.go.body);
      b.removed = true;
      if (this.watched === b) this.watched = undefined;
      this.tweens.add({ targets: b.face ?? b.go, alpha: 0, scale: 0.4, duration: 350 });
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
    if (this.finishedCount === this.balls.length) { this.running = false; this.hooks.onAllFinished(this.getRecords()); }
  }

  /** 드물게 경사판을 벗어난 공은 빈 공간에 복귀시켜 다시 낙하시킨다. 완주 처리는 하지 않는다. */
  private recoverFinishBall(b: BallState): void {
    const start = FIN_GATE_Y - 100;
    for (let y = start; y >= FIN_TOP - 360; y -= 30) {
      const half = Math.min(W / 2 - WALL - BALL_R - 2, FIN_GAP / 2 + FIN_GATE_Y - y - 36);
      for (let offset = 0; offset <= half; offset += 30) for (const sign of offset === 0 ? [1] : [-1, 1]) {
        const x = W / 2 + offset * sign;
        if (this.racing.some(o => o !== b && !o.removed && Math.hypot(o.go.x-x,o.go.y-y) < BALL_R*2+2)) continue;
        if (!this.clearSpot(x, y, BALL_R + 2)) continue;
        wake(b.go.body);
        M.Body.setPosition(b.go.body, { x, y });
        b.go.setVelocity(0, -1);
        b.prevX = x;
        b.prevY = y;
        b.anchor = { x, y, t: this.elapsed };
        return;
      }
    }
  }

  private stalledSince = 0;
  private unjam(waiting: boolean): boolean {
    if (!waiting) { this.stalledSince = 0; return false; }
    this.stalledSince = Math.max(this.stalledSince || this.elapsed, this.lastFinishPass);
    if (this.elapsed - this.stalledSince < GATE_IDLE_MS) return false;
    for (const b of this.racing) {
      const dy = FIN_GATE_Y - b.go.y;
      if (Math.abs(b.go.x - W / 2) < 130 && dy > -6 && dy < 130) {
        wake(b.go.body);
        b.go.setVelocity(this.rng.range(-2.5, 2.5), -3);
      }
    }
    this.unstuck++;
    this.stalledSince = 0;
    return true;
  }

  // 방송 중계 카메라: 물리/난수에는 영향을 주지 않는 실시간 연출.
  private camClock = 0;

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
    let lead: BallState | undefined;
    let rear: BallState | undefined;
    for (const b of this.racing) {
      if (b.removed) continue;
      const y = b.go.y;
      if (!lead || y > lead.go.y) lead = b;
      if (!rear || y <= rear.go.y) rear = b;
    }
    let target = finish;
    if (lead && rear) {
      const normal = this.finishedCount > 0 ? finish : clamp(lead.go.y - PB_VIEW_H * 0.58);
      const phase = this.camClock % 11000;
      const remaining = this.balls.length - this.finishedCount;
      target = normal;
      if (this.finishedCount > 0 && remaining <= 3) {
        target = clamp(rear.go.y - PB_VIEW_H * 0.5);
      } else if (phase >= 7500) {
        let focus = rear;
        if (phase < 9500) {
          if (!this.middle || this.middle.removed || this.camClock >= this.nextFocusCheck) {
            this.middle = this.middleRunner() ?? rear;
            this.nextFocusCheck = this.camClock + 350;
          }
          focus = this.middle;
        }
        const away = clamp(focus.go.y - PB_VIEW_H * 0.5);
        if (Math.abs(away - normal) > 420) target = away;
      }
    }
    // Keep both edges in view outside the funnel. Manual tracking takes priority.
    const finalGroup = this.balls.length - this.finishedCount <= 3;
    if (finalGroup && rear && lead) {
      const span = lead.go.y - rear.go.y;
      if (span < 570) target = clamp((lead.go.y + rear.go.y) / 2 - PB_VIEW_H / 2);
      else if (this.winMode === 'last') target = clamp(rear.go.y - PB_VIEW_H / 2);
    }
    if (this.slowUntil > 0) target = finish;
    if (!this.reducedMotion) {
      const zoom = this.watched ? 1 : this.slowUntil > 0 ? 1.19 :
        finalGroup && rear && rear.go.y > FIN_TOP + 65 ? 1.12 : 1;
      cam.setZoom(cam.zoom + (zoom - cam.zoom) * (1 - Math.exp(-delta / 165)));
    }
    if (this.watched && !this.watched.removed) target = clamp(this.watched.go.y - PB_VIEW_H / 2);
    const step = (target - cam.scrollY) * (1 - Math.exp(-delta * 0.004));
    const cap = 2.5 * delta;
    cam.scrollY += Phaser.Math.Clamp(step, -cap, cap);
  }
}
