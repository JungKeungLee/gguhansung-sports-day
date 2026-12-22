import { describe, expect, it } from 'vitest';
import { MAX_BALLS, type BallRecord, parseEntries, rankBalls } from '../src/pinball/entries';
import { chooseGateEvent } from '../src/pinball/gateRules';
import { chaosOrder, mapPhysics } from '../src/pinball/maps';
import { Rng } from '../src/game/rng';

describe('핀볼 참가자 입력', () => {
  it('닉네임*개수 문법: 예시 → 총 8개, 공마다 고유 ID', () => {
    const r = parseEntries('난워니*3\n김옥독*2\n야뿌\n다뮤*2');
    expect(r.errors).toEqual([]);
    expect(r.total).toBe(8);
    expect(r.balls.filter((b) => b.name === '난워니').map((b) => b.ordinal)).toEqual([1, 2, 3]);
    expect(new Set(r.balls.map((b) => b.id)).size).toBe(8);
  });
  it('중복 닉네임 허용(줄이 달라도 번호 이어짐), 빈 줄 무시', () => {
    const r = parseEntries('야뿌\n\n야뿌*2');
    expect(r.total).toBe(3);
    expect(r.balls.map((b) => b.ordinal)).toEqual([1, 2, 3]);
  });
  it('입력 검증: 빈 닉네임·잘못된 개수·최대 개수 초과', () => {
    expect(parseEntries('*3').errors.length).toBe(1);
    expect(parseEntries('야뿌*0').errors.length).toBe(1);
    expect(parseEntries('야뿌*abc').errors.length).toBe(1);
    expect(parseEntries(`야뿌*${MAX_BALLS + 1}`).errors[0]).toContain(`${MAX_BALLS}`);
    expect(parseEntries(`야뿌*${MAX_BALLS}`).errors).toEqual([]);
  });
});

describe('핀볼 우승 방식', () => {
  const rec = (id: string, t: number | null, order: number | null): BallRecord =>
    ({ id, name: id, ordinal: 1, label: id, color: 0, finishTime: t, finishOrder: order, unstuckCount: 0 });
  it('A(먼저 도착): 도착 순서 오름차순, 미완주 제외, 시간 무관', () => {
    // 시간과 도착 순서가 어긋나도 순위는 도착 순서만 따름
    const r = rankBalls([rec('a', 9.0, 2), rec('b', 10.1, 1), rec('c', null, null)], 'first');
    expect(r.winner?.id).toBe('b');
    expect(r.rows.map((x) => [x.id, x.rank])).toEqual([['b', 1], ['a', 2]]);
    expect(r.complete).toBe(false);
  });
  it('같은 시간이어도 도착 순서가 달라 공동 순위 없음', () => {
    const r = rankBalls([rec('a', 5, 1), rec('b', 5, 2), rec('c', 5, 3)], 'first');
    expect(r.rows.map((x) => x.rank)).toEqual([1, 2, 3]);
  });
  it('B(마지막 도착): 전원 완주 전에는 우승자 없음, 완주 후 가장 늦은 공 1등', () => {
    expect(rankBalls([rec('a', 12.5, 2), rec('c', null, null)], 'last').winner).toBeNull();
    const r = rankBalls([rec('a', 12.5, 2), rec('b', 10.1, 1), rec('c', 15.0, 3)], 'last');
    expect(r.rows.map((x) => [x.id, x.rank])).toEqual([['c', 1], ['a', 2], ['b', 3]]);
  });
});

describe('핀볼 결과 복사', () => {
  it('도착 순서 표기, 완주 시간 제외', async () => {
    const { formatPinballCopy } = await import('../src/pinball/result');
    const r = (id: string, name: string, ordinal: number, order: number): BallRecord =>
      ({ id, name, ordinal, label: name, color: 0, finishTime: 1, finishOrder: order, unstuckCount: 0 });
    const recs = [r('a', '난워니', 2, 4), r('b', '돈까스', 8, 3), r('c', '김옥독', 1, 2), r('d', '야뿌', 1, 1)];
    const text = formatPinballCopy(rankBalls(recs, 'last'), 'last', 4);
    expect(text.split('\n')).toEqual([
      '꾸한성 핀볼 레이스', '우승 방식: 마지막 도착 우승', '참가 공: 4개', '',
      '🥇 1등: 난워니 2번 (4번째 도착)', '🥈 2등: 돈까스 8번 (3번째 도착)', '🥉 3등: 김옥독 1번 (2번째 도착)', '4등: 야뿌 1번 (1번째 도착)',
    ]);
    expect(text).not.toMatch(/초/);
  });
});

describe('핀볼 참가자 통합 (멤버 선택 + 자유 입력)', () => {
  it('멤버 줄 + 자유 입력 합산, 같은 이름 번호 이어짐, 최대 공 개수 제한', async () => {
    const { buildEntries } = await import('../src/pinball/entries');
    const r = buildEntries([{ name: '김옥독', count: 2 }, { name: '야뿌', count: 1 }], '돈까스*10\n치킨*5\n김옥독');
    expect(r.errors).toEqual([]);
    expect(r.total).toBe(19);
    expect(r.balls.filter((b) => b.name === '돈까스').length).toBe(10);
    expect(r.balls.filter((b) => b.name === '김옥독').map((b) => b.ordinal)).toEqual([1, 2, 3]);
    expect(new Set(r.balls.map((b) => b.id)).size).toBe(19);
    expect(buildEntries([{ name: '야뿌', count: MAX_BALLS - 5 }], '돈까스*10').errors[0]).toContain(`최대 ${MAX_BALLS}개`);
    const full = buildEntries([], '돈까스*1500');
    expect(full.errors).toEqual([]);
    expect(full.balls).toHaveLength(1500);
    expect(buildEntries([], '', ['야뿌: 공 개수는 1 이상의 숫자로 입력해주세요']).errors.length).toBe(1);
  });
});

describe('핀볼 같은 스텝 동시 도착', () => {
  it('공 고유 ID 번호순으로 도착 순서 부여 (ball-10이 ball-9 뒤)', async () => {
    const { orderSameStep } = await import('../src/pinball/entries');
    expect(orderSameStep([{ id: 'ball-10' }, { id: 'ball-2' }, { id: 'ball-9' }]).map((x) => x.id)).toEqual(['ball-2', 'ball-9', 'ball-10']);
  });
});

describe('쉼표 구분 입력', () => {
  it('쉼표·줄바꿈 혼합, 공백 닉네임 허용', () => {
    expect(parseEntries('돈까스*3,피자*3,햄버거*3').total).toBe(9);
    const r = parseEntries('돈까스*3, 피자*3\n햄버거*3, 짜장면*10');
    expect(r.errors).toEqual([]);
    expect(r.total).toBe(19);
    expect(parseEntries('맛있는 피자*3 , 치킨').lines).toEqual([{ name: '맛있는 피자', count: 3 }, { name: '치킨', count: 1 }]);
    expect(parseEntries('야뿌,,*2').errors.some((e) => e.includes('닉네임이 비어'))).toBe(true);
  });
});

describe('핀볼 결승 이벤트·튕김 감소', () => {
  it('실제 폭발 다음에만 바람 또는 블랙홀이 나오고, 다시 폭발한다', () => {
    let rolls = 0;
    const random = () => { rolls++; return 0.9; };
    expect(chooseGateEvent(0, random)).toBe('blast');
    expect(rolls).toBe(0); // 첫 폭발을 고르는 데 난수 소모 없음
    expect(chooseGateEvent(1, () => 0.1)).toBe('hole');
    expect(chooseGateEvent(1, random)).toBe('wind');
    expect(chooseGateEvent(2, random)).toBe('blast');
    expect(chooseGateEvent(3, () => 0.3)).toBe('hole');
    expect(chooseGateEvent(4, random)).toBe('blast');
    expect(chooseGateEvent(0, random, 'wind')).toBe('wind'); // 개발 QA
  });

  it('다른 맵의 돌풍·블랙홀도 결승 폭발 완료 전에는 발동 불가', async () => {
    const { canSpawnHazard } = await import('../src/pinball/gateRules');
    expect(canSpawnHazard('gust', false)).toBe(false);
    expect(canSpawnHazard('blackhole', false)).toBe(false);
    expect(canSpawnHazard('bomb', false)).toBe(true);
    expect(canSpawnHazard('warp', false)).toBe(true);
    expect(canSpawnHazard('gust', true)).toBe(true);
    expect(canSpawnHazard('blackhole', true)).toBe(true);
  });

  it('기본 맵은 유지하고 나머지 맵의 공·핀·판·회전체 반발이 낮아짐', () => {
    expect(mapPhysics('basic').ball).toBe(0.25);
    for (const id of ['maze', 'rotor', 'portal', 'chaos'] as const) {
      const p = mapPhysics(id);
      expect(p.ball).toBe(0.38);
      expect(p.pin).toBe(0.4);
      expect(p.plate).toBe(0.24);
      expect(p.rotor).toBe(0.28);
    }
  });
});

describe('핀볼 결승 한쪽 끝 고정형 회전 날개와 공통 스타일', () => {
  it('5개 맵이 같은 검정 배경·회색 경계선, 고유 포인트 색만 사용', async () => {
    const { PINBALL_MAPS } = await import('../src/pinball/maps');
    for (const map of PINBALL_MAPS) {
      expect(map.theme.bgTop).toBe(0x04070a);
      expect(map.theme.bgBottom).toBe(0x04070a);
      expect(map.theme.stroke).toBe(0xb8c6cf);
      expect(map.theme.accent).toBeGreaterThan(0);
    }
  });
  it('결승 입구 왼쪽에 고정, 두 배 길이로 360도 회전하고 경사판 사이 여유 공간 확보', async () => {
    const { finishFlipperMount, finishFlipperAngle, FIN_ROTOR } = await import('../src/pinball/maps');
    const width = 800, gap = 46, gateY = 5287;
    const f = finishFlipperMount(width, gap, gateY, 45);
    expect(gateY - f.y).toBe(55);
    expect(f.x).toBeLessThan(width / 2);
    expect(f.len).toBe(144);
    expect(finishFlipperAngle(0)).toBeCloseTo(FIN_ROTOR.maxAngle);
    const period = 2 * Math.PI / FIN_ROTOR.omega * 1000;
    expect(finishFlipperAngle(period / 2)).toBeCloseTo(FIN_ROTOR.start - Math.PI);
    expect(finishFlipperAngle(period)).toBeCloseTo(FIN_ROTOR.start - 2 * Math.PI);
    for (let a = FIN_ROTOR.minAngle; a <= FIN_ROTOR.maxAngle; a += 0.01) {
      for (const along of [0, f.len]) for (const side of [-1, 1]) {
        const x = f.x + Math.cos(a) * along - Math.sin(a) * side * f.thick / 2;
        const y = f.y + Math.sin(a) * along + Math.cos(a) * side * f.thick / 2;
        const rightClear = ((width / 2 + gap / 2 + 2) - x + gateY - y) / Math.SQRT2 - 9;
        expect(rightClear).toBeGreaterThan(32);
        expect(y).toBeLessThan(gateY - 32);
      }
    }
  });
});

describe('기본 핀볼 경사로 코스', () => {
  it('갈림길·합류·좌우 경사로를 만들고 핀과 회전 반경 사이의 안전 공간을 확보한다', async () => {
    const { buildPinballMap } = await import('../src/pinball/maps');
    const rotors: {x:number;y:number;len:number;w:number;arms:number}[] = [];
    const pins: {x:number;y:number;r:number}[] = [];
    const bumpers: {x:number;y:number;r:number}[] = [];
    const plates: {x:number;y:number;w:number;h:number;deg:number}[] = [];
    const result = buildPinballMap('basic', {
      W: 800, H: 5600, WALL: 40, FINISH_Y: 4480, rng: new Rng(1),
      rect: (x,y,w,h,deg) => { plates.push({x,y,w,h,deg}); },
      wallRotor: () => {},
      pin: (x,y,r=7) => { pins.push({x,y,r}); },
      rotor: (x,y,len,w,arms = 1) => { rotors.push({x,y,len,w,arms}); },
      bumper: (x,y,r=18) => bumpers.push({x,y,r}), portal: () => {},
    });
    expect(result.speedCap).toBe(16);
    expect(plates.length).toBeGreaterThan(19); // 긴 S자 대각선 활주로(판 6개) 제거
    expect(plates.some(p=>p.h>=500)).toBe(true);
    expect(plates.filter(p=>p.y<330)).toHaveLength(4);
    expect(rotors.map(r=>r.arms)).toEqual([1,3,2,2]);
    expect(bumpers).toHaveLength(6);
    expect(pins).toHaveLength(55); // 활주로 자리에 엇갈린 핀 2줄(13개) 추가
    for (const p of pins) for (const q of pins) {
      if (p !== q && p.y === q.y) expect(Math.abs(p.x - q.x)).toBeGreaterThanOrEqual(84);
    }
    expect(rotors.some(r => r.w < 0)).toBe(true);
    expect(rotors.some(r => r.w > 0)).toBe(true);
    // 점에서 회전한 경사판 면까지의 최단 거리
    const clearance = (x:number,y:number,p:typeof plates[number]) => {
      const a=p.deg*Math.PI/180, dx=x-p.x, dy=y-p.y;
      return Math.hypot(Math.max(0,Math.abs(dx*Math.cos(a)+dy*Math.sin(a))-p.w/2),
        Math.max(0,Math.abs(-dx*Math.sin(a)+dy*Math.cos(a))-p.h/2));
    };
    for (const circle of [...pins, ...bumpers, ...rotors.map(r=>({...r,r:r.len/2+6}))]) {
      for (const p of plates) expect(clearance(circle.x,circle.y,p)-circle.r).toBeGreaterThan(26);
    }
    for (const b of bumpers) {
      for (const p of pins) expect(Math.hypot(b.x-p.x,b.y-p.y)-b.r-p.r).toBeGreaterThan(26);
      for (const r of rotors) expect(Math.hypot(b.x-r.x,b.y-r.y)-b.r-r.len/2).toBeGreaterThan(26);
    }
    for (const r of rotors) {
      expect(Math.min(r.x - 40, 760 - r.x) - r.len / 2).toBeGreaterThan(32);
      for (const p of pins) expect(Math.hypot(p.x-r.x,p.y-r.y)).toBeGreaterThanOrEqual(r.len/2+42);
    }
    // 경사판이 한 줄 전체를 가로막지 않는 수준의 통과 공간.
    for (const p of plates) expect(p.w*Math.cos(p.deg*Math.PI/180)).toBeLessThan(500);
  });
});

describe('결승 회전막대 안전 복귀', () => {
  it('정상 통로와 경사판 밖 공을 구분', async () => {
    const { outsideFinishFunnel } = await import('../src/pinball/maps');
    expect(outsideFinishFunnel(400,5321,800,46,5287,4950)).toBe(false);
    expect(outsideFinishFunnel(200,5321,800,46,5287,4950)).toBe(true);
    expect(outsideFinishFunnel(200,5000,800,46,5287,4950)).toBe(false);
    expect(outsideFinishFunnel(200,5232,800,46,5287,4950)).toBe(true);
  });
  it('모든 각도에서 고속 공의 양면 관통과 끝점 접촉을 검사한다', async () => {
    const {paddleHit}=await import('../src/pinball/maps');
    for(let deg=0;deg<360;deg++){
      const a=-deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
      for(const side of [-1,1]){
        const dx=-s*side*45,dy=c*side*45;
        const hit=paddleHit(80*c+dx,80*s+dy,80*c-dx,80*s-dy,-2*dx,-2*dy,0,0,144,a,a-.027,13);
        expect(hit).not.toBeNull();
        expect(hit!.vx*dx+hit!.vy*dy).toBeGreaterThan(0);
      }
    }
    expect(paddleHit(159,0,158,0,-1,0,0,0,144,0,0,13)).toBeTruthy();
    expect(paddleHit(169,0,168,0,-1,0,0,0,144,0,0,13)).toBeNull();
  });
});

it('랜덤 맵은 같은 유형을 연달아 놓지 않고 범퍼 구간을 분리한다', () => {
  for (let seed = 0; seed < 1000; seed++) {
    const order = chaosOrder(new Rng(seed));
    expect(order).toEqual(chaosOrder(new Rng(seed)));
    expect([...order].sort()).toEqual(['bumps','fill', 'maze', 'maze', 'rotor', 'rotor']);
    expect(order.at(-1)).not.toBe('bumps');
    expect(order.some((kind, i) => kind === order[i - 1])).toBe(false);
  }
});

describe('중계 순위', () => {
  it('높이로 미완주 순위를 추정하고 완주 순서를 우선하며 원본 순서를 보존한다', async () => {
    const { liveOrder } = await import('../src/pinball/live');
    const make = (id: string, y: number, finishOrder: number | null = null) =>
      ({ id, label: id, color: 1, y, finishOrder, progress: 0 });
    const rows = [make('a', 90), make('b', 10, 2), make('c', 20, 1), make('d', 50)];
    expect(liveOrder(rows, 'first').map(r => r.id)).toEqual(['c','b','a','d']);
    expect(liveOrder(rows, 'last').map(r => r.id)).toEqual(['d','a','b','c']);
    expect(rows.map(r => r.id)).toEqual(['a','b','c','d']);
  });
});

it('미로 맵의 오른쪽 갈림길에서 핀과 범퍼 사이에 공 지름 이상의 공간을 남긴다', async () => {
  const { buildPinballMap } = await import('../src/pinball/maps');
  const pins: number[][] = [], bumpers: number[][] = [];
  buildPinballMap('maze', {
    W: 800, H: 5600, WALL: 40, FINISH_Y: 5287, rng: new Rng(1),
    pin: (x, y, r = 7) => pins.push([x, y, r]),
    bumper: (x, y, r = 18) => bumpers.push([x, y, r]),
    rect() {}, wallRotor() {}, rotor() {}, portal() {},
  });
  expect(bumpers.length).toBeGreaterThan(0);
  for (const [x, y, r] of bumpers) {
    for (const [px, py, pr] of pins) {
      expect(Math.hypot(px - x, py - y) - pr - r).toBeGreaterThan(26);
    }
  }
});

describe('핀볼 대규모 결과', () => {
  it('1,500개 공의 순서가 모두 보존되고 마지막 공만 꼴등 모드에서 우승한다', async () => {
    const { liveOrder } = await import('../src/pinball/live');
    const { formatPinballCopy } = await import('../src/pinball/result');
    const all = parseEntries('시청자*1500').balls.map((ball, i) => ({
      ...ball, label: '시청자' + ball.ordinal, y: 0, progress: 100,
      finishOrder: i + 1, finishTime: i / 10, unstuckCount: 0, portals: 0,
    }));
    const result = rankBalls(all, 'last');
    expect(result.winner?.id).toBe(all.at(-1)?.id);
    expect(liveOrder(all, 'last').map(b => b.id)).toEqual(result.rows.map(b => b.id));
    expect(new Set(result.rows.map(r => r.id)).size).toBe(1500);
    expect(formatPinballCopy(result, 'last', 1500)).toContain('1500등: 시청자 1번');
  });
});

describe('핀볼 퍼스나콘과 반전',()=>{
  it('최대 인원도 이름, 순서, 수량 유지 · 스킬은 멤버 이름 공만 (퍼스나콘 외형과 분리)',async()=>{
    const {dress,badges}=await import('../src/pinball/memberPowers');
    const balls=parseEntries('참가자*'+MAX_BALLS).balls;
    const mixed=dress(balls,[],new Rng(3));
    expect(mixed.length).toBe(MAX_BALLS);
    expect(mixed.map(({member,badge,...b})=>b)).toEqual(balls);
    expect(mixed.every(b=>b.member===undefined && badges[b.badge!]!==undefined)).toBe(true); // 일반 공: 외형만, 스킬 없음
    const named=dress(parseEntries('야뿌*3,만조*2,모야').balls,['nanwony'],new Rng(5));
    expect(named.map(b=>b.member)).toEqual(['yappu','yappu','yappu','manjo','manjo','moya']); // 멤버 공: 자기 스킬
    expect(named.every(b=>badges[b.badge!].member==='nanwony')).toBe(true);  // 퍼스나콘은 선택 멤버에서
  });
  it('11명 고유 스킬과 꾸로의 장난은 실제 공의 속도만 변경한다',async()=>{
    const {power,title,impulse}=await import('../src/pinball/memberPowers');
    const {CHARACTERS}=await import('../src/game/characters');
    const ball={x:240,y:1200,vx:3,vy:4};
    for(const c of CHARACTERS){
      const kind=power(c.id);
      expect(title(kind)).toContain(c.name);
      expect(title(kind)).not.toContain(c.ult.name);
      const v=impulse(kind,ball,ball,{nx:0,ny:-1},new Rng(5));
      expect(v).not.toBeNull();
      expect(Math.hypot(...v!)).toBeLessThanOrEqual(16);
    }
    expect(impulse('kkuro',ball,ball,{nx:0,ny:-1},new Rng(5))![0]).toBeLessThan(0);
  });
  it('5개 맵 모두 워프를 생성하지 않는다',async()=>{
    const {buildPinballMap,PINBALL_MAPS}=await import('../src/pinball/maps');
    for(const map of PINBALL_MAPS)for(let seed=0;seed<20;seed++){
      buildPinballMap(map.id,{W:800,H:5500,WALL:40,FINISH_Y:4480,rng:new Rng(seed),
        pin(){},rect(){},rotor(){},wallRotor(){},bumper(){},portal(){throw Error(map.id)}});
    }
  });
});

it('핀볼 전용 스킬은 충돌한 면 밖으로 튀고 과속하지 않는다',async()=>{
  const {moves,impulse}=await import('../src/pinball/memberPowers');
  const ball={x:200,y:1200,vx:8,vy:10};
  const rng=new Rng(19);
  for(const id of Object.keys(moves) as Array<keyof typeof moves>){
    if(id==='kkuro')continue;
    for(let i=0;i<36;i++){
      const nx=Math.cos(i*Math.PI/18),ny=Math.sin(i*Math.PI/18);
      const [x,y]=impulse(id,ball,ball,{nx,ny},rng)!;
      expect(x*nx+y*ny).toBeGreaterThan(0);
      expect(Math.hypot(x,y)).toBeLessThanOrEqual(16);
    }
  }
});

describe('구독 기간별 핀볼 공',()=>{
  it('선택한 멤버들의 모든 퍼스나콘에서 공마다 개별 무작위 배치, 배치는 공 정보에 고정',async()=>{
    const {dress,byMember,badges}=await import('../src/pinball/memberPowers');
    const base=parseEntries('참가자*400').balls;
    const mixed=dress(base,['manjo','nanwony'],new Rng(10));
    const pool=[...byMember.get('manjo')!,...byMember.get('nanwony')!];
    expect(mixed.every(b=>pool.includes(b.badge!))).toBe(true);
    expect(new Set(mixed.map(b=>b.badge)).size).toBe(pool.length);           // 선택 멤버 퍼스나콘 전부 사용
    expect(new Set(mixed.map(b=>badges[b.badge!].member))).toEqual(new Set(['manjo','nanwony']));
    expect(dress(base,['manjo','nanwony'],new Rng(10))).toEqual(mixed);      // 같은 시드 → 같은 배치
    expect(base.every(b=>b.badge===undefined)).toBe(true);                    // 원본 공 정보는 그대로
    expect(dress(base,['yappu'],new Rng(1)).every(b=>byMember.get('yappu')!.includes(b.badge!))).toBe(true);
  });
  it('전체 랜덤에서 11명과 144개 그림을 모두 사용할 수 있다',async()=>{
    const {dress,badges}=await import('../src/pinball/memberPowers');
    const balls=dress(parseEntries('테스트*1500').balls,[],new Rng(123));
    expect(new Set(balls.map(b=>b.badge)).size).toBe(144);
    expect(new Set(balls.map(b=>badges[b.badge!].member)).size).toBe(11); // 외형 멤버 11명 모두
    expect(new Set(badges.map(b=>[b.member,b.tier,b.month].join())).size).toBe(badges.length);
  });
  it('꾸로가 공의 위치를 건너뛰지 않고 안전한 속도로 방해한다',async()=>{
    const {trickKick}=await import('../src/pinball/memberPowers');
    const rng=new Rng(123);
    for(let i=0;i<100;i++){
      for(const kind of ['quake','wave','clock','swap'] as const){
        const [x,y]=trickKick(kind,4,12,-1,rng);
        expect(Math.hypot(x,y)).toBeLessThanOrEqual(16);
        if(kind==='quake')expect(y).toBeLessThan(0);
        if(kind==='wave'||kind==='swap')expect(x).toBeLessThan(0);
        if(kind==='clock')expect(Math.hypot(x,y)).toBeLessThan(5);
      }
    }
  });
});

it('완주 목록을 재사용해도 매 시점의 중계 순위와 완주 기록이 유지된다', async()=>{
  const {raceBoard,liveOrder}=await import('../src/pinball/live');
  for(const mode of ['first','last'] as const){
    const all=Array.from({length:60},(_,i)=>({id:String(i),label:String(i),color:1,y:i%7,progress:0,finishOrder:i+1}));
    const finished:typeof all=[];
    for(let count=0;count<=all.length;count++){
      const moving=all.slice(count).map(b=>({...b,finishOrder:null}));
      const expected=liveOrder([...moving,...finished],mode);
      const snapshot=raceBoard(moving,finished,mode);
      if(count<all.length)finished.push(all[count]);
      expect(snapshot).toEqual(expected);
    }
  }
});
