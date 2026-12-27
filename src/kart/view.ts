import { pickupView } from './pickupView';
import { stageAt } from './track';
import { gridSlot, spotSeconds } from './broadcast';
import * as T from 'three';
import { buildKart, buildKkuro } from './models';
import { Rng } from '../game/rng';
import {
  belts,
  overGap,
  exposed,
  jumpHeight,
  fallTime,
  courses,
  obstacleX,
  quicksand,
  railBoost,
  warning,
  duration,
  type Race,
} from './race';

const white = '#fff6df',
  dark = '#131327',
  cyan = '#55fcff';
export function makeView(canvas: HTMLCanvasElement, race: Race) {
  const course = courses[race.map],
    neon = course.neon;
  const rng = new Rng(182 + race.map);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(55, canvas.width / canvas.height, 0.15, 430);
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setSize(canvas.width, canvas.height, false);
  scene.fog = new T.FogExp2(course.sky, 0.008);
  const sun = new T.DirectionalLight(0xffedde, 2.3);
  sun.position.set(12, 30, -10);
  scene.add(sun, new T.HemisphereLight(0xfffaff, 0x9876ea, 1.6));
  const {
    frame,
    cuts,
    layout: { lap, zones, tunnel, traps },
  } = race.route;
  const edge = race.limit + 2;
  const box = new T.BoxGeometry();
  const materials = new Map<string, T.Material>();
  function paint(color: string, lit = false) {
    const key = color + lit;
    if (!materials.has(key))
      materials.set(
        key,
        lit
          ? new T.MeshStandardMaterial({ color, metalness: 0.25, roughness: 0.35 })
          : new T.MeshBasicMaterial({ color }),
      );
    return materials.get(key)!;
  }
  const tile = document.createElement('canvas');
  tile.width = tile.height = 512;
  const surface = tile.getContext('2d')!;
  surface.fillStyle = ['#251735', '#06778b', '#20142c', '#9bd8fa', '#172436', '#221c33', '#3b2416'][race.map];
  surface.fillRect(0, 0, 512, 512);
  surface.strokeStyle = neon;
  surface.globalAlpha = 0.38;
  if (race.map === 0 || race.map === 4 || race.map === 5) {
    for (let i = 0; i < 512; i += 128) surface.strokeRect(i, 0, 128, 512);
    for (let i = 0; i < 512; i += 128) surface.strokeRect(0, i, 512, 128);
  } else {
    for (let i = 0; i < 200; i++) {
      surface.lineWidth = rng.range(0.5, 3.5);
      surface.beginPath();
      const x = rng.range(0, 512),
        y = rng.range(0, 512);
      surface.moveTo(x, y);
      for (let j = 1; j <= 4; j++)
        surface.lineTo(x + j * 9, y + rng.range(-1, 1) * (race.map === 1 ? 3 : 15));
      surface.stroke();
    }
  }
  const floorTex = new T.CanvasTexture(tile);
  floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping;
  floorTex.repeat.set(24, 24);
  floorTex.colorSpace = T.SRGBColorSpace;
  const floor = new T.Mesh(new T.PlaneGeometry(1150, 1150), new T.MeshBasicMaterial({ map: floorTex }));
  if (race.map === 4) {
    floor.scale.setScalar(4);
    floorTex.repeat.set(96, 96);
  }
  floor.rotation.x = -Math.PI / 2;
  const ground = race.map === 3 ? -46 : race.map === 6 ? -40 : -25;
  floor.position.y = ground;
  scene.add(floor);
  const parts = new Map<string, T.Matrix4[]>();
  // 도로 위를 덮을 수 있는 구조물(터널 벽·천장, 갱도 지붕, 게이트)은 따로 모아
  // 카메라와 캐릭터 사이를 가리면 투명하게 만든다.
  const veilParts = new Map<string, T.Matrix4[]>();
  let veiling = false;
  function block(
    d: number,
    x: number,
    y: number,
    w: number,
    h: number,
    l: number,
    color: string,
    shortcut = false,
    roll = 0,
  ) {
    const { p, angle, pitch } = frame(d, x, y, shortcut);
    const m = new T.Matrix4()
      .makeRotationFromEuler(new T.Euler(h < 1 ? pitch : 0, angle, roll, 'YXZ'))
      .scale(new T.Vector3(w, h, l))
      .setPosition(p);
    const bucket = veiling ? veilParts : parts;
    if (!bucket.has(color)) bucket.set(color, []);
    bucket.get(color)!.push(m);
  }
  // Continuous road strips follow both the elevation and the inside of tight bends.
  function strip(x: number, w: number, h: number, color: string) {
    const points: number[] = [],
      indices: number[] = [];
    for (let i = 0; i <= lap; i++) {
      for (const side of [-1, 1])
        points.push(...frame(i, x + (side * w) / 2, h + Math.min(3, jumpHeight(race.map, i))).p.toArray());
      const j = i * 2;
      if (i && !overGap(race.map, i - 1)) indices.push(j - 2, j, j - 1, j - 1, j, j + 1);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    geo.setIndex(indices);
    scene.add(new T.Mesh(geo, paint(color)));
  }
  strip(0, 2 * edge + 1, 0, course.road);
  // The mint road narrows after the split and widens at the merge.
  for (const cut of cuts) {
    function ribbon(from: number, to: number, color: string, height: number) {
      const vertices: number[] = [],
        indices: number[] = [];
      for (let d = cut.start; d <= cut.end; d++) {
        const half = cut.width(d, race.limit) + 1.7;
        for (const factor of [from, to]) vertices.push(...frame(d, factor * half, height, true).p.toArray());
        const j = 2 * (d - cut.start);
        if (j && !(cut.upper && j > 80 && j <= 136)) indices.push(j - 2, j, j - 1, j - 1, j, j + 1);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
      g.setIndex(indices);
      scene.add(new T.Mesh(g, paint(color)));
    }
    ribbon(-1, 1, cut.upper ? '#352559' : '#126068', 0.055);
    ribbon(-1, -0.944, cut.upper ? '#ffca50' : '#77fff2', 0.093);
    ribbon(0.944, 1, cut.upper ? '#ffca50' : '#77fff2', 0.093);
    if (cut.upper) {
      const wall = cut.start + 68;
      block(wall, 0, -6, 12.4, 12, 1.1, '#3b2437', true);
      for (let i = -5; i <= 5; i += 2) block(wall, i, -2, 0.85, 3.8, 1.35, '#ff6b37', true, -0.35);
      block(wall, 0, -0.18, 12.4, 0.32, 1.28, '#ffcd56', true);
      for (let j = 80; j <= 216; j += 12) {
        for (const side of [-1, 1]) block(cut.start + j, side * 5.8, 0.55, 0.42, 0.9, 11.8, '#ffa941', true);
        if ((j - 80) % 36 === 0) block(cut.start + j, 0, -9, 3.5, 17, 4, '#443755', true);
      }
    }
    for (let d = cut.start + 8; d < cut.end - 7; d += 14) {
      if (cut.upper && d - cut.start > 40 && d - cut.start < 68) continue;
      for (const side of [-1, 1]) {
        const { p, angle, pitch } = frame(d, side * 0.83, 0.135, true);
        const key = '#abffcd';
        if (!parts.has(key)) parts.set(key, []);
        parts.get(key)!.push(
          new T.Matrix4()
            .makeRotationFromEuler(new T.Euler(pitch, angle - side * 0.97, 0, 'YXZ'))
            .scale(new T.Vector3(0.41, 0.048, 2.27))
            .setPosition(p),
        );
      }
    }
  }
  for (const sign of [-1, 1]) {
    strip(sign * (edge - 1), 0.14, 0.024, white);
    strip(sign * edge, 0.95, 0.02, dark);
    for (let i = 0; i < lap; i += 3) {
      if (jumpHeight(race.map, i) > 0) {
        const h = jumpHeight(race.map, i);
        if (h <= 3) block(i, sign * (edge - 1), h + 0.12, 1, 0.18, 3, neon);
        continue;
      }
      if (exposed(race.map, i)) {
        block(i, sign * (edge - 0.5), 0.08, 1, 0.1, 3.2, i % 6 ? '#ff372e' : '#ffd13a');
        continue;
      }
      const cut = cuts.find((c) => sign === c.side && i >= c.start - 3 && i <= c.end + 3);
      if (cut) {
        const gap = cut.away[i - cut.start] ?? 0;
        if (gap > edge + 12) block(i, sign * edge, 0.42, 0.28, 0.84, 4.6, neon);
        continue;
      }
      block(i, sign * (edge - 0.52), 0.045, 0.7, 0.08, 3.35, i % 6 ? white : neon);
      block(i, sign * (edge + 0.36), 0.46, 0.4, 0.92, 4.6, '#322944');
      block(i, sign * (edge + 0.36), 1, 0.45, 0.15, 4.6, neon);
      if (i % 12 === 0) block(i, (sign * (edge - 1)) / 3, 0.025, 0.11, 0.04, 3, '#91899e');
      if (i % 24 === 0) {
        block(i, sign * (edge + 0.48), 3, 0.2, 6, 0.2, dark);
        block(i, sign * (edge + 0.48), 5, 0.23, 2, 0.24, white);
      }
    }
  }
  for (let i = 0; i < edge * 4; i++) {
    for (let j = 0; j < 3; j++)
      block(j * 0.5, (i - (edge * 2 - 0.5)) * 0.5, 0.05, 0.51, 0.08, 0.55, (i + j) % 2 ? dark : white);
  }
  const signs: { d: number; banner: T.Mesh }[] = [];
  const ramps = cuts.filter((k) => k.upper).map((k) => k.start - 54);
  const sprint = race.map === 4 ? [lap - 348, lap - 144] : [];
  for (const d of [0, ...(race.mode === 'item' ? zones : []), ...ramps, ...sprint]) {
    for (const side of [-1, 1]) block(d, side * edge, 4, 0.85, 8, 0.85, neon);

    const { p, angle } = frame(d, 0, 8);
    const label = document.createElement('canvas');
    label.width = 1024;
    label.height = 112;
    const ctx = label.getContext('2d')!;
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, 1024, 112);
    ctx.fillStyle = neon;
    ctx.fillRect(0, 0, 1024, 8);
    ctx.fillRect(0, 104, 1024, 8);
    ctx.fillStyle = white;
    ctx.font = 'italic 900 78px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      d === 0
        ? '▚  FINISH  ▚'
        : ramps.includes(d)
          ? '2F   ↑   BOOST ONLY'
          : sprint.includes(d)
            ? d === sprint[0]
              ? 'FINAL   S-BEND'
              : '▲   LAST JUMP   ▲'
            : '★  ITEM ZONE  ★',
      512,
      86,
    );
    const tex = new T.CanvasTexture(label);
    tex.colorSpace = T.SRGBColorSpace;
    const banner = new T.Mesh(
      new T.PlaneGeometry(edge * 2, 1.75),
      new T.MeshBasicMaterial({ map: tex, transparent: true }),
    );
    banner.position.copy(p);
    banner.rotation.y = angle + Math.PI;
    banner.translateZ(0.47);
    scene.add(banner);
    signs.push({ d, banner });
  }
  if (race.map === 1) {
    for (let d = 0; d < lap; d += 3)
      if (!jumpHeight(race.map, d)) block(d, 0, 0.012, edge * 2 - 2, 0.018, 0.09, '#39232b');
    if (race.mode === 'item')
      for (let d = 534; d <= 543; d += 3) {
        const x = race.limit * 0.6;
        block(d, x, 0.05, 4.6, 0.06, 3.2, '#d98419');
        block(d, x, 0.1, 3.8, 0.04, 1.2, neon);
      }
    if (race.mode === 'item')
      for (let d = 36; d < lap; d += 60) {
        if (exposed(race.map, d) || jumpHeight(race.map, d)) continue;
        const x = edge + 1.6;
        block(d, x, 1, 2.6, 2, 2, '#8d4626');
        block(d, x, 1.6, 2.7, 0.35, 2.1, neon);
        block(d, x, 2.25, 1.9, 0.5, 1.6, neon);
      }
  }
  if (race.map === 2) {
    veiling = true;
    for (const cut of cuts)
      for (let d = cut.start + 58; d <= cut.end - 58; d += 7) {
        for (const side of [-1, 1]) {
          block(d, side * 7, 5, 1, 10, 1, '#78472c', true);
          block(d, side * 6.4, 5, 0.25, 4, 0.4, neon, true);
        }
        block(d, 0, 10, 15, 1, 1, '#a96839', true);
        block(d, 0, 11, 16, 1.5, 8, '#372642', true);
        block(d, 0, 9.4, 4, 0.18, 0.5, white, true);
      }
    veiling = false;
    for (const x of [-2, 2]) strip(x, 0.18, 0.034, '#c4b4ab');
  }
  if (race.map === 3) {
    for (let d = 150; d < 360; d += 3) block(d, 0, 0.024, edge * 2 - 2, 0.027, 3.3, '#89ddfb');
    veiling = true;
    for (let d = 160; d < 216; d += 16) {
      for (const side of [-1, 1]) block(d, side * (edge + 1), 5, 2, 14, 3, '#bcfaff', false, side * 0.17);
      block(d, 0, 12, edge * 2, 2, 3, white);
    }
    veiling = false;
  }
  if (race.map === 4) {
    for (let d = lap - 330; d < lap - 15; d += 9) {
      if (jumpHeight(race.map, d) > 0) continue;
      for (const side of [-1, 1])
        block(d, side * (edge + 0.45), 2.2, 0.36, 4.4, 0.38, d % 18 ? '#ff4359' : '#ffda57');
    }
    for (const [start, end] of belts)
      for (let d = start; d < end; d += 3) {
        block(d, 0, 0.027, 6, 0.03, 3.32, '#101727');
        for (const side of [-1, 1]) block(d, side * 2.9, 0.065, 0.14, 0.08, 3.3, neon);
        block(d, 0, 0.06, 4.8, 0.06, 0.35, neon);
      }
  }
  // High clearance for the overhead camera. Lights trace the full acceleration zone.
  veiling = true;
  for (const [entry, exit] of tunnel) {
    for (let d = entry; d < exit; d += 3) {
      for (const side of [-1, 1]) {
        block(d, side * (edge + 1.2), 11, 1.5, 28, 5, dark);
        block(d, side * (edge + 0.36), 3, 0.3, 0.45, 5, cyan);
        if ((d - entry) % 9 === 0) block(d, side * (edge + 0.32), 10, 0.45, 18, 0.6, neon);
      }
      block(d, 0, 25, edge * 2 + 4, 1, 6, dark);
      if ((d - entry) % 9 === 0) {
        block(d, 0, 24, edge * 2, 0.32, 0.8, cyan);
        for (const x of [-2, 2]) block(d, x, 0.055, 2.9, 0.07, 0.65, cyan);
      }
    }
  }
  veiling = false;
  const obstacles = traps.map((d) => {
    let m: T.Mesh;
    if (race.map === 5) {
      // 급행 철로: 도로를 가로지르는 레일 카트
      m = new T.Mesh(box, paint('#ff4b3e'));
      m.scale.set(4.2, 2.3, 2.5);
      const glass = new T.Mesh(box, paint(neon));
      glass.scale.set(1.02, 0.28, 1.04);
      glass.position.y = 0.16;
      const roof = new T.Mesh(box, paint('#fff1c4'));
      roof.scale.set(1.06, 0.12, 1.08);
      roof.position.y = 0.56;
      m.add(glass, roof);
    } else if (race.map === 6) {
      // 고분: 좌우로 굴러다니는 돌덩이
      m = new T.Mesh(new T.IcosahedronGeometry(1.75, 1), paint('#8a6a52', true));
      const band = new T.Mesh(new T.TorusGeometry(1.62, 0.13, 6, 20), paint(neon));
      band.rotation.y = Math.PI / 2;
      m.add(band);
    } else {
      m = new T.Mesh(new T.OctahedronGeometry(1.6), paint('#ff4728', true));
      const ring = new T.Mesh(new T.TorusGeometry(1.45, 0.11, 6, 20), paint('#ffde75'));
      m.add(ring);
    }
    scene.add(m);
    for (let x = -edge; x < edge; x += 2) block(d, x, 0.09, 1.9, 0.09, 1, x % 4 ? '#ffbb13' : dark);
    return { d, m };
  });
  const centre = Array.from({ length: lap / 4 }, (_, i) => frame(i * 4).p);
  for (const cut of cuts) for (let d = cut.start; d < cut.end; d += 4) centre.push(frame(d, 0, 0, true).p);
  for (let i = 0; i < lap; i += race.map === 4 ? 18 : 6) {
    const height = rng.range(10, 40),
      x = rng.range(27, 60);
    const point = frame(i, x).p;
    if (centre.some((p) => (p.x - point.x) ** 2 + (p.z - point.z) ** 2 < (edge + 9) ** 2)) continue;

    if (race.map === 1) {
      if (i % 48) continue;
      block(i, x, -6, 9, 6, 19, '#4d2132');
      block(i, x, -3, 10, 1, 20, neon);
      block(i, x, 6, 0.75, 20, 0.75, '#562336');
      for (let j = 0; j < 3; j++) block(i, x, 2 + j * 4, 12 - j * 2, 3.8, 0.4, white);
      block(i, x + 2, 15, 4, 2.4, 0.25, '#df2649');
      continue;
    }
    if (race.map === 2 || race.map === 3) {
      const snow = race.map === 3;
      block(i, x, height / 2 - 11, 10, height, 11, snow ? '#548aca' : '#433451');
      for (const side of [-1, 1]) {
        const h = height * 0.56;
        block(
          i,
          x + side * 2,
          height - 11,
          4,
          h,
          5,
          side === 1 ? neon : snow ? white : '#9861e6',
          false,
          -side * 0.23,
        );
      }
      continue;
    }
    if (race.map === 6) {
      if (i % 18) continue;
      // 멀리 보이는 계단식 봉분
      for (let j = 0; j < 4; j++)
        block(i, x, -30 + j * 4 + 2, 22 - j * 5, 4, 22 - j * 5, j % 2 ? '#6b4430' : '#57361f');
      block(i, x, -12.6, 4, 1.2, 4, neon);
      continue;
    }
    if (race.map === 4) {
      const sector = stageAt(i / lap);
      const light = ['#ffe48a', '#f78146', '#ff3914', '#62faff', '#ffce34', '#65ffad', '#ff3358'][sector];
      if (sector === 2) {
        block(i, x, -6, 14, 5, 20, light);
        block(i, x, 1, 4, height * 0.38, 4, '#ff9426');
      } else if (sector === 4) {
        for (const z of [-1, 1]) block(i, x + z * 3, height / 2 - 12, 1, height, 1, light);
        block(i, x, height - 12, 12, 1, 1, light);
      } else if (sector === 5) {
        block(i, x, 4, 10, 26, 12, '#102546');
        for (let j = 0; j < 6; j++) block(i, x - 5.1, 2 * j, 0.2, 0.5, 8, light);
      } else {
        block(i, x, height / 2 - 12, 6, height, 6, '#515c6f');
        for (let j = 0; j < 4; j++) block(i, x, height - 13 - j * 3, 6.2, 1, 6.2, j % 2 ? dark : light);
        if (i % 24 === 0) block(i, x, height - 10, 5, 3, 21, light);
      }
      continue;
    }
    block(i, x, height / 2 - 9, 10, height, 10, '#201735');
    block(i, x, height - 9, 10.2, 0.55, 10.2, i % 12 ? neon : cyan);
    for (let j = 0; j < height - 10; j += 3)
      block(i, x - 5.05, j, 0.1, 0.5, 7, rng.pick([neon, '#67447c', '#9670a9']));
  }
  // 다른 도로(교차로·인접 차선·지름길) 위를 피해 구조물을 세운다.
  const clear = (d: number, x: number, below: number, room: number) => {
    const at = frame(d, x).p;
    return !centre.some((p) => (p.x - at.x) ** 2 + (p.z - at.z) ** 2 < room ** 2 && p.y < at.y - below);
  };
  const quiet = (d: number) => {
    const m = d % lap;
    return (
      !jumpHeight(race.map, d) && !overGap(race.map, d) && !tunnel.some(([a, b]) => m >= a - 6 && m < b + 6)
    );
  };
  // 지름길이 갈라지는 쪽에는 기둥·석상을 세우지 않는다.
  const forked = (d: number, side = 0) =>
    cuts.some((c) => (!side || side === c.side) && d >= c.start - 14 && d <= c.end + 14);
  if (race.map === 5) {
    for (let d = 0; d < lap; d += 3) {
      if (overGap(race.map, d)) continue;
      // 고가 상판과 침목
      block(d, 0, -0.55, edge * 2 + 1.6, 0.9, 3.4, '#3d3550');
      block(d, 0, 0.02, 6.4, 0.03, 0.7, '#5b4636');
      if (d % 12 === 0 && clear(d, 0, 4, edge + 6)) {
        const h = frame(d).p.y - ground;
        block(d, 0, -h / 2 - 0.9, 3.4, h, 2.6, '#4b4560');
        block(d, 0, -1.3, edge * 2 + 1, 0.9, 2.8, '#5e5778');
      }
      if (d % 36 === 0 && quiet(d) && !exposed(race.map, d) && !forked(d)) {
        veiling = true;
        for (const side of [-1, 1]) block(d, side * (edge + 1.3), 4.6, 0.4, 9.2, 0.4, '#2a2436');
        block(d, 0, 9.1, edge * 2 + 3.4, 0.5, 0.5, '#6d6584');
        block(d, 0, 8.3, edge * 2, 0.12, 0.12, neon);
        veiling = false;
      }
    }
    for (const x of [-2.2, 2.2]) strip(x, 0.22, 0.04, '#cfc8dd');
    for (const d of traps)
      for (let k = -1; k <= 1; k += 2) block(d + k * 1.1, 0, 0.05, edge * 2, 0.05, 0.25, '#cfc8dd');
  }
  if (race.map === 6) {
    for (let d = 0; d < lap; d += 3) {
      if (overGap(race.map, d)) continue;
      // 계단식 흙 둔덕
      const h = frame(d).p.y - ground;
      block(d, 0, -h / 2 - 0.12, edge * 2 + 12, h, 3.4, d % 6 ? '#4a2f22' : '#55362a');
    }
    for (let d = 0; d < lap; d += 4) {
      if (!quiet(d)) continue;
      for (const side of [-1, 1])
        for (const rank of [2.8, 4.9]) {
          const x = side * (edge + rank);
          if (forked(d, side) || !clear(d, x, -8, edge + 1.2)) continue;
          // 흙빛 병사 석상
          block(d, x, 1.05, 0.95, 2.1, 0.75, '#a8714a');
          block(d, x, 1.45, 1.05, 0.55, 0.85, '#7d4b31');
          block(d, x, 2.45, 0.62, 0.62, 0.62, '#c48b5e');
          block(d, x, 2.92, 0.28, 0.32, 0.28, '#3b2318');
          if (d % 8 === 0) block(d, x + side * 0.6, 1.6, 0.12, 3.2, 0.12, '#6e5240');
        }
    }
    for (let d = 30; d < lap; d += 60) {
      if (!quiet(d) || exposed(race.map, d) || forked(d)) continue;
      veiling = true;
      for (const side of [-1, 1]) {
        block(d, side * (edge + 1.1), 4.6, 1.3, 9.2, 1.3, '#7a2a1c');
        block(d, side * (edge + 1.1), 0.4, 1.9, 0.8, 1.9, '#3b2318');
      }
      block(d, 0, 9.6, edge * 2 + 5, 0.8, 1.8, '#7a2a1c');
      block(d, 0, 10.4, edge * 2 + 7, 0.6, 2.6, '#2f201a');
      block(d, 0, 8.9, edge * 2, 0.35, 0.4, neon);
      veiling = false;
    }
    for (let d = quicksand[0]; d < quicksand[1]; d += 3)
      for (const side of [-1, 1]) block(d, side * (edge * 0.75), 0.03, edge * 0.5, 0.03, 3.3, '#b8925a');
  }
  if (race.map === 5)
    for (let d = railBoost[0]; d < railBoost[1]; d += 3) {
      block(d, 0, 0.06, 4.8, 0.05, 0.35, neon);
      for (const side of [-1, 1]) block(d, side * 2.9, 0.07, 0.14, 0.08, 3.3, neon);
    }
  // Local batches let Three.js skip distant sections of the long circuit.
  for (const [color, matrices] of parts) {
    const cells = new Map<string, T.Matrix4[]>();
    for (const m of matrices) {
      const key =
        race.map === 4 ? Math.floor(m.elements[12] / 320) + ',' + Math.floor(m.elements[14] / 320) : 'all';
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key)!.push(m);
    }
    for (const list of cells.values()) {
      const mesh = new T.InstancedMesh(box, paint(color), list.length);
      list.forEach((m, i) => mesh.setMatrixAt(i, m));
      scene.add(mesh);
    }
  }
  const veils = [...veilParts].map(([color, list]) => {
    const material = new T.MeshBasicMaterial({ color, transparent: true });
    const mesh = new T.InstancedMesh(box, material, list.length);
    list.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.computeBoundingSphere();
    scene.add(mesh);
    return { mesh: mesh as T.Mesh, material, fade: 1, own: true };
  });
  // 결승·아이템 존 현수막도 시선을 가리면 투명하게 (보이기 여부는 draw 에서 관리)
  for (const { banner } of signs)
    veils.push({ mesh: banner, material: banner.material as T.MeshBasicMaterial, fade: 1, own: false });
  const bannerMeshes = signs.map((s) => s.banner as T.Object3D);
  // InstancedMesh.raycast 는 인스턴스 전부를 검사하므로, 구조물을 xz 격자에 미리 나눠 두고
  // 시선이 지나는 칸의 상자만 각자의 로컬 공간에서 정확히 검사한다.
  const CELL = 12;
  type Piece = { veil: number; inv: T.Matrix4; seen: number };
  const grid = new Map<number, Piece[]>();
  const cellKey = (x: number, z: number) =>
    (Math.floor(x / CELL) + 2048) * 4096 + Math.floor(z / CELL) + 2048;
  const corner = new T.Vector3();
  [...veilParts.values()].forEach((list, veil) =>
    list.forEach((m) => {
      const piece = { veil, inv: m.clone().invert(), seen: 0 };
      let x0 = Infinity,
        x1 = -Infinity,
        z0 = Infinity,
        z1 = -Infinity;
      for (let k = 0; k < 8; k++) {
        corner.set(k & 1 ? 0.5 : -0.5, k & 2 ? 0.5 : -0.5, k & 4 ? 0.5 : -0.5).applyMatrix4(m);
        x0 = Math.min(x0, corner.x);
        x1 = Math.max(x1, corner.x);
        z0 = Math.min(z0, corner.z);
        z1 = Math.max(z1, corner.z);
      }
      // 시선은 CELL/2 간격으로 표본을 찍으므로 반 칸만큼 넓혀 등록해 모서리를 스치는 경우도 잡는다.
      const pad = CELL / 2;
      for (let cx = Math.floor((x0 - pad) / CELL); cx <= Math.floor((x1 + pad) / CELL); cx++)
        for (let cz = Math.floor((z0 - pad) / CELL); cz <= Math.floor((z1 + pad) / CELL); cz++) {
          const key = cellKey(cx * CELL, cz * CELL);
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key)!.push(piece);
        }
    }),
  );
  const unit = new T.Box3(new T.Vector3(-0.5, -0.5, -0.5), new T.Vector3(0.5, 0.5, 0.5));
  const ray = new T.Raycaster(),
    local = new T.Ray(),
    from = new T.Vector3(),
    to = new T.Vector3(),
    at = new T.Vector3(),
    probe = new T.Vector3(),
    goal = new T.Vector3(),
    sight = new T.Vector3(),
    hits: T.Intersection[] = [];
  let stamp = 0;
  // 선분 eye→target 을 가리는 구조물 인덱스를 blocked 에 추가
  function sweep(eye: T.Vector3, target: T.Vector3, blocked: Set<number>) {
    stamp++;
    const steps = Math.ceil(eye.distanceTo(target) / (CELL / 2));
    let lastKey = -1;
    for (let s = 0; s <= steps; s++) {
      probe.lerpVectors(eye, target, s / steps);
      const key = cellKey(probe.x, probe.z);
      if (key === lastKey) continue;
      lastKey = key;
      for (const piece of grid.get(key) ?? []) {
        if (piece.seen === stamp || blocked.has(piece.veil)) continue;
        piece.seen = stamp;
        from.copy(eye).applyMatrix4(piece.inv);
        to.copy(target).applyMatrix4(piece.inv);
        const span = from.distanceTo(to);
        local.set(from, to.sub(from).divideScalar(span));
        if (local.intersectBox(unit, at) && at.distanceTo(from) <= span) blocked.add(piece.veil);
      }
    }
  }
  // 카메라 → 캐릭터(머리·카트) 시선을 가리는 구조물을 서서히 투명하게
  function unveil(eye: T.Vector3, subject: T.Object3D, mix: number) {
    const blocked = new Set<number>();
    for (const h of [2.4, 0.9]) {
      sight
        .copy(subject.position)
        .setY(subject.position.y + h)
        .sub(eye);
      const far = sight.length() - 1.2;
      if (far <= 0) continue;
      sight.normalize();
      sweep(eye, goal.copy(eye).addScaledVector(sight, far), blocked);
      ray.set(eye, sight);
      ray.far = far;
      hits.length = 0;
      ray.intersectObjects(bannerMeshes, false, hits);
      for (const hit of hits) blocked.add(veils.findIndex((v) => v.mesh === hit.object));
    }
    veils.forEach((v, i) => {
      v.fade += ((blocked.has(i) ? 0.14 : 1) - v.fade) * Math.max(mix, 0.35);
      v.material.opacity = v.fade;
      v.material.depthWrite = v.fade > 0.97;
      if (v.own) v.mesh.visible = v.fade > 0.03;
    });
  }

  const sparks = new T.BufferGeometry();
  const particles = [];
  for (let i = 0; i < 2400; i++)
    particles.push(rng.range(-155, 155), rng.range(-4, 46), rng.range(-155, 155));
  sparks.setAttribute('position', new T.Float32BufferAttribute(particles, 3));
  scene.add(new T.Points(sparks, new T.PointsMaterial({ color: neon, size: 0.19 })));
  const icon = document.createElement('canvas');
  icon.width = icon.height = 128;
  const ctx = icon.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 128, 128);
  gradient.addColorStop(0, '#4bf5ff');
  gradient.addColorStop(0.55, '#6352fd');
  gradient.addColorStop(1, '#ff478f');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#ffec92';
  ctx.lineWidth = 9;
  ctx.strokeRect(4, 4, 120, 120);
  ctx.fillStyle = 'white';
  ctx.font = 'bold 104px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('?', 64, 100);
  const texture = new T.CanvasTexture(icon);
  texture.colorSpace = T.SRGBColorSpace;
  const itemSkin = new T.MeshBasicMaterial({ map: texture });
  const items = race.items.map((item) => {
    const m = new T.Mesh(box, itemSkin);
    const { p, angle } = frame(item.d, item.x, 1.35);
    m.position.copy(p);
    scene.add(m);
    return { item, m, angle, y: p.y };
  });
  const kkuro = buildKkuro();
  scene.add(kkuro);
  kkuro.renderOrder = 5;
  const shock = [0, 1, 2].map(() => {
    const m = new T.Mesh(
      new T.RingGeometry(0.9, 1, 64),
      new T.MeshBasicMaterial({
        color: [0xffc144, 0xffab35, 0x95ffe5, 0xdbffff, 0xff9922, 0xffd23f, 0xff8a3d][race.map],
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
      }),
    );
    scene.add(m);
    return m;
  });
  const cars = race.cars.map((c) => {
    const { model, animate, suit } = buildKart(c);
    scene.add(model);
    const burst = new T.Group();
    model.add(burst);
    for (let i = 0; i < 10; i++) {
      const gem = new T.Mesh(box, paint(i % 2 ? '#fff592' : '#80ffff'));
      gem.rotation.set(0.42, i, 0.76);
      burst.add(gem);
    }
    const hazard = new T.Group();
    model.add(hazard);
    const arc = new T.BufferGeometry(),
      points: number[] = [];
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4;
      const x = Math.sin(a) * 1.38,
        z = Math.cos(a) * 1.38;
      const zig = 0.32;
      const rise = 2;
      points.push(
        x,
        0,
        z,
        x + zig,
        rise * 0.38,
        z,
        x + zig,
        rise * 0.38,
        z,
        x - zig,
        rise * 0.61,
        z,
        x - zig,
        rise * 0.61,
        z,
        x,
        rise,
        z,
      );
    }
    arc.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    hazard.add(
      new T.LineSegments(
        arc,
        new T.LineBasicMaterial({
          color: ['#ffab39', neon, neon, white, neon, neon, neon][race.map],
        }),
      ),
    );
    for (let n = 0; n < 7; n++) {
      const m = new T.Mesh(box, paint(['#ffc33a', neon, neon, white, neon, neon, neon][race.map]));
      hazard.add(m);
    }
    const shadow = new T.Mesh(
      new T.CircleGeometry(1, 20),
      new T.MeshBasicMaterial({ color: 0x050717, transparent: true, opacity: 0.54 }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(1.47, 1.98, 1);
    shadow.position.y = 0.12;
    model.add(shadow);
    const tag = document.createElement('canvas');
    tag.width = 320;
    tag.height = 78;
    const ctx = tag.getContext('2d')!;
    ctx.fillStyle = '#0b0c20ed';
    ctx.strokeStyle = c.def.color;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(4, 4, 312, 70, 27);
    ctx.fill();
    ctx.stroke();
    ctx.font = 'bold 43px sans-serif';
    ctx.fillStyle = 'white';
    ctx.textAlign = 'center';
    ctx.fillText(c.def.name, 160, 54);
    const nameMap = new T.CanvasTexture(tag);
    nameMap.colorSpace = T.SRGBColorSpace;
    const name = new T.Sprite(new T.SpriteMaterial({ map: nameMap }));
    name.position.y = 3.65;
    name.scale.set(3, 0.73, 1);
    model.add(name);
    const shield = new T.Mesh(
      new T.SphereGeometry(2, 16, 12),
      new T.MeshBasicMaterial({
        color: cyan,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      }),
    );
    shield.position.y = 1.15;
    model.add(shield);
    return { model, c, animate, name, shield, burst, hazard, suit, dressed: false };
  });
  const parade = new T.Scene();
  const lens = new T.OrthographicCamera(-12, 12, 7.2, -7.2, 0.1, 60);
  lens.position.z = 14;
  parade.add(sun.clone(), new T.HemisphereLight(0xffffff, 0xffdcec, 1.85));
  function dress(fabrics: Map<number, HTMLCanvasElement>) {
    for (const entry of cars) {
      const tile = fabrics.get(entry.c.id);
      if (tile && !entry.dressed) {
        entry.suit(tile);
        entry.dressed = true;
      }
    }
  }
  // 출발 전 소개: 한 명씩 회전대 위에서 소개한 뒤 전체 라인업
  const stage = new T.Group();
  {
    const disc = new T.Mesh(
      new T.CylinderGeometry(4.6, 5, 0.5, 48),
      new T.MeshStandardMaterial({ color: '#2a2446', roughness: 0.5 }),
    );
    const rim = new T.Mesh(new T.TorusGeometry(4.75, 0.12, 8, 64), new T.MeshBasicMaterial({ color: white }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.26;
    stage.add(disc, rim);
    stage.visible = false;
    parade.add(stage);
  }
  function introduce(t: number) {
    const spot = Math.floor(t / spotSeconds);
    const solo = spot < cars.length;
    stage.visible = solo;
    if (solo) {
      const rim = stage.children[1] as T.Mesh;
      (rim.material as T.MeshBasicMaterial).color.set(cars[spot].c.def.color);
      stage.position.set(3.2, -5.6, -2);
      stage.rotation.set(0.32, 0, 0);
    }
    cars.forEach(({ model, animate, name, shield, burst, hazard }, i) => {
      if (model.parent !== parade) parade.add(model);
      name.visible = shield.visible = burst.visible = hazard.visible = false;
      if (solo) {
        model.visible = i === spot;
        if (i !== spot) return;
        const k = (t % spotSeconds) / spotSeconds;
        model.scale.setScalar(2.05 * Math.min(1, 0.75 + k * 2));
        model.position.set(3.2, -5.2, 0);
        model.rotation.set(0.3, -0.9 + k * 1.5, 0);
        animate(t, k < 0.55 ? 2 : 4);
        return;
      }
      model.visible = true;
      model.scale.setScalar(1);
      const slot = gridSlot(i, cars.length);
      model.position.set(slot.x, slot.y - 1.16, 0);
      model.rotation.set(0.26, -0.33 + 0.42 * Math.sin(t * 0.96 + i * 0.11), 0);
      animate(t);
    });
    renderer.render(parade, lens);
  }
  function restoreGrid() {
    if (cars[0].model.parent === parade)
      for (const { model } of cars) {
        model.scale.setScalar(1);
        scene.add(model);
      }
  }
  // 개발 전용: 카메라→캐릭터 시선을 가리는 불투명 물체 검사 (QA 스크립트용, 배포 빌드에서 제거)
  let probeTarget: { subject: T.Object3D; target: Race['cars'][number]; mode: string } | null = null;
  if (import.meta.env.DEV) (window as any).__kr = { renderer, scene };
  if (import.meta.env.DEV)
    (window as any).__kartProbe = () => {
      if (!probeTarget) return null;
      const { subject, target, mode } = probeTarget;
      const skip = new Set<T.Object3D>([kkuro, ...halos, ...shock]);
      for (const e of cars) skip.add(e.model);
      const solid: T.Object3D[] = [];
      scene.children.forEach((o) => {
        if (skip.has(o) || !o.visible || !(o instanceof T.Mesh)) return;
        const m = o.material as T.Material & { opacity: number };
        if (m.transparent && m.opacity < 0.5) return;
        solid.push(o);
      });
      const blocked: string[] = [];
      for (const h of [2.4, 0.9]) {
        const goal = subject.position.clone().setY(subject.position.y + h);
        const dir = goal.clone().sub(camera.position);
        const r = new T.Raycaster(camera.position.clone(), dir.clone().normalize(), 0, dir.length() - 1.2);
        const hit = r.intersectObjects(solid, false)[0];
        if (hit)
          blocked.push(
            ((hit.object as T.Mesh).material as T.MeshBasicMaterial).color?.getHexString?.() ??
              hit.object.type,
          );
      }
      return {
        mode,
        d: +(target.d % lap).toFixed(1),
        tunnel: target.tunnel,
        shortcut: target.shortcut,
        blocked,
      };
    };
  let onBridge = 0,
    cave = 0;
  // 터널 질주 연출: 캐릭터 앞에서 뒤로 흘러가는 빛 고리
  const halos = Array.from({ length: 6 }, () => {
    const m = new T.Mesh(
      new T.TorusGeometry(1, 0.035, 4, 40),
      new T.MeshBasicMaterial({
        color: cyan,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    m.visible = false;
    scene.add(m);
    return m;
  });
  let lastTime = -1,
    anchor = 0,
    offset = 0;
  const drawPickups = pickupView(scene, race);
  function draw(id: number, high: boolean, snap = false, auto = false, front = false) {
    restoreGrid();
    const target = race.cars.find((c) => c.id === id)!;
    const elapsed = race.time - lastTime;
    const mix = lastTime < 0 || snap ? 1 : 1 - Math.exp(-Math.max(elapsed, 1 / 60) * 6);
    const distance =
      target.d -
      (auto && !snap
        ? Math.min(10, Math.max(0, target.d - Math.min(...race.cars.map((c) => c.d))) * 0.58)
        : 0);
    anchor += (distance - anchor) * mix;
    offset += (target.x * (auto ? 0.25 : 0.68) - offset) * mix;
    lastTime = race.time;
    const pad = (edge - 8) * 0.8;
    const lead = front ? target.d : anchor;
    const attempt = target.rampStart >= 0 ? Math.max(0, 1 - (race.time - target.missAt) / 1.25) : 0;
    onBridge +=
      ((target.shortcut || (target.rampStart >= 0 && target.missAt < 0) ? 1 : attempt) - onBridge) * mix;
    function follow(d: number, x: number, y: number) {
      const point = frame(d, x, y).p;
      return onBridge < 0.001 ? point : point.lerp(frame(d, x, y, true).p, onBridge);
    }
    // 터널·갱도 지름길: 카메라를 낮추고 당겨 천장 아래에서 따라간다.
    const legacy = import.meta.env.DEV && (window as any).__noVeil; // QA 비교용: 수정 전 카메라
    const covered = !legacy && (target.tunnel || (race.map === 2 && target.shortcut));
    cave += ((covered ? 1 : 0) - cave) * mix;
    const pos = follow(
      // 추적 시점은 캐릭터 상체와 카트 뒷모습이 크게 보이도록 조금 더 가깝고 낮게
      lead +
        (front
          ? 8
          : (high ? -18 - pad : auto ? -11 - pad : -9.6 - pad * 0.7) + cave * (high ? 2 : 2.5 + pad * 0.4)),
      front ? target.x + 2 : offset,
      front ? 3.95 : (high ? 18 + pad : auto ? 10 + pad : 6.1) - cave * (high ? 4 : auto ? 3 + pad : 1.0),
    );
    const look = follow(
      lead + (front ? 0 : high ? 1 : 4),
      front ? target.x : offset * 0.72,
      front ? 1.64 : high || auto ? 1 : 1.45,
    );
    drawPickups();
    const time = race.time,
      phase = race.attack;
    pos.y += jumpHeight(race.map, target.d) * 0.68;
    look.y += jumpHeight(race.map, target.d) * 0.72;
    if (target.falling) {
      look.x += Math.sign(target.x) * Math.cos(frame(target.d).angle) * 5;
      look.z -= Math.sign(target.x) * Math.sin(frame(target.d).angle) * 5;
      look.y -= Math.min(5, (time - target.hit) * 4);
    }
    const tremor = phase < warning ? 0 : Math.max(0, 1 - (phase - warning) / 1.3);
    pos.y += tremor * Math.sin(time * 43) * 0.32;
    camera.position.copy(pos);
    camera.lookAt(look);
    for (const { d, banner } of signs) {
      const delta = ((lead - d + lap * 1.5) % lap) - lap * 0.5;
      banner.visible = snap || delta < 0 || delta > 26;
    }
    for (const { d, m } of obstacles) {
      const x = obstacleX(d, time, race.limit);
      const f = frame(d, x, race.map === 5 ? 1.3 : race.map === 6 ? 1.75 : 1.45);
      m.position.copy(f.p);
      if (race.map === 5) m.rotation.set(0, f.angle, 0);
      else if (race.map === 6) m.rotation.set(0, f.angle, -x / 1.75, 'YXZ');
      else m.rotation.set(time * 2, time * 3, 0.2);
    }
    const fov = target.tunnel ? 68 : front ? 48 : high ? 55 : target.boost > time ? 62 : 55;
    if (Math.abs(fov - camera.fov) > 0.01) {
      camera.fov += (fov - camera.fov) * mix;
      camera.updateProjectionMatrix();
    }
    floorTex.offset.y = race.map === 1 ? time * 0.045 : 0;
    for (const { item, m, angle, y } of items) {
      m.visible = time >= item.ready;
      if (!m.visible) continue;
      m.rotation.set(0.16, angle + time * 1.7, 0.12);
      m.position.y = y + Math.sin(time * 4 + item.x) * 0.23;
      m.scale.setScalar(1.48 * (item.ready ? Math.min(1, (time - item.ready) * 5) : 1));
    }
    kkuro.visible = phase >= 0;
    if (kkuro.visible) {
      const windup = phase < warning ? Math.sin((phase / warning) * Math.PI) : 0;
      const depth = 5,
        unit = depth * Math.tan((camera.fov * Math.PI) / 360);
      kkuro.position
        .set(unit * 1.02, unit * (0.32 + windup * 0.17 + Math.cos(phase * 5) * 0.046), -depth)
        .applyQuaternion(camera.quaternion)
        .add(pos);
      kkuro.lookAt(pos);
      kkuro.rotateZ(0.21 * Math.sin(phase * 7));
      kkuro.scale.setScalar(unit * 0.177 * Math.min(1, phase * 4, (duration - phase) * 2.5));
    }
    shock.forEach((m, i) => {
      const v = (phase - warning - i * 0.48) / 1.67;
      m.visible = v >= 0 && v < 1;
      if (m.visible) {
        const f = frame(lead + (1 - v) * 9, 0, 0.5, target.shortcut);
        m.position.copy(f.p);
        m.rotation.set(f.pitch - Math.PI / 2, f.angle, 0, 'YXZ');
        m.scale.setScalar(0.2 + v * 17);
        m.material.opacity = 0.85 * (1 - v);
      }
    });
    for (const { model, c, animate, name, shield, burst, hazard } of cars) {
      shield.visible = c.shield > race.time;
      model.visible =
        (!c.finish || (snap && c.id === id) || race.time - c.finish < 0.1) &&
        (front ? c.d < lead + 2 : c.d > anchor - (high ? 13 : 6));
      if (!model.visible) continue;
      const fall = c.falling ? (time - c.hit) / fallTime : 0;
      const outward = Math.min(1, fall * 2.5);
      const x = c.x + (Math.sign(c.x) * (edge + 4) - c.x) * outward;
      const { p, angle, pitch } = frame(c.d, x, jumpHeight(race.map, c.d), c.shortcut);
      p.y += Math.max(0, 1 - (time - c.returned) / 0.55) ** 2 * 4 - Math.max(0, fall - 0.31) ** 2 * 32;
      const gate = cuts.find((k) => k.upper && c.d >= k.start && c.d < k.end);
      if (gate) {
        const s = c.d - gate.start;
        if (c.upper && s > 40 && s < 68) p.y += 4 * Math.sin(((s - 40) * Math.PI) / 28);
        if (c.rampStart >= 0) {
          const fallProgress = Math.max(0, Math.min(1, (time - c.missAt) / 1.25));
          const ramp = frame(Math.min(c.d, c.rampStart + 66), x, 0, true).p;
          const u = Math.max(0, Math.min(1, (s - 40) / 26));
          ramp.y = p.y + 4.15 + u * 6.5 - 5 * u * u;
          if (s <= 40) ramp.y = frame(c.d, x, 0, true).p.y;
          p.lerp(ramp, c.missAt < 0 ? 1 : 1 - fallProgress * fallProgress);
        }
      }
      animate(time);
      hazard.visible = c.hit > 0 && time - c.hit < 1.5 && c.slow > time;
      if (hazard.visible) {
        const effect = race.trickId();
        hazard.scale.set(effect === 2 ? 1.6 : 1, effect === 3 ? 3 : 1, 1);
        hazard.rotation.y = time * (effect === 1 ? 14 : 5);
        hazard.children.forEach((m, j) => {
          if (!j) return;
          const q = ((time - c.hit) * 1.6 + j * 0.393) % 1;
          m.position.set(Math.sin(j) * 1.52, 0.29 + q * 2.48, Math.cos(j) * 1.52);
          m.rotation.set(j, q * 4, j + q * 6);
          m.scale.setScalar((1 - q) * 0.38);
        });
      }
      const age = (time - c.pickup) / 0.64;
      burst.visible = age >= 0 && age < 1;
      if (burst.visible)
        burst.children.forEach((gem, i) => {
          const a = (i * Math.PI) / 5 + age;
          gem.position.set(Math.sin(a) * age * 3, 1.9 + Math.cos(a) * age * 2.5, -0.4 - age);
          gem.scale.setScalar(0.29 * (1 - age));
        });
      model.position.copy(p);
      const hop = Math.min(1, (time - c.hit) / 0.68);
      model.position.y += Math.sin(hop * Math.PI) * (race.trickId() === 4 && !c.falling ? 5.2 : 1.12);
      if (time - c.trapHit < 0.6) model.position.y += Math.sin(((time - c.trapHit) * Math.PI) / 0.6) * 1.4;
      model.rotation.order = 'YXZ';
      model.rotation.x = pitch;
      model.rotation.y =
        angle +
        (time - c.trapHit < 0.6 ? ((time - c.trapHit) * Math.PI * 2) / 0.6 : 0) +
        (race.mode === "speed" ? 0.49 : 0.22) * c.drift +
        c.steer * 0.025;
      model.rotation.z = c.slow > race.time ? 0.13 * Math.sin(25 * race.time) : -0.052 * c.drift;
      if (c.rampStart >= 0 && c.missAt >= 0) model.rotation.z = (2 * Math.PI * (time - c.missAt)) / 1.25;
      if (c.falling) model.rotation.z = -Math.sign(c.x) * fall * 4;
      name.visible = !front && (c.id === id || Math.abs(c.d - anchor) < (high ? 13 : 19));
      name.scale.set(c.id === id ? 3.1 : 2.45, c.id === id ? 0.76 : 0.6, 1);
      name.position.y = c.id === id ? 4.13 : 3.93;
    }
    const subject = cars.find((e) => e.c.id === id)!.model;
    if (!legacy) unveil(pos, subject, mix);
    if (import.meta.env.DEV)
      probeTarget = { subject, target, mode: front ? 'front' : high ? 'high' : auto ? 'auto' : 'chase' };
    const glow = target.tunnel && !front;
    halos.forEach((m, i) => {
      m.visible = glow;
      if (!glow) return;
      const u = (i + ((time * 5.5) % 1)) / halos.length;
      const f = frame(target.d + 26 - u * 30, 0, 5.2);
      m.position.copy(f.p);
      m.rotation.set(0, f.angle, 0);
      m.scale.set(edge + 0.6, 6, 1);
      (m.material as T.MeshBasicMaterial).opacity = 0.55 * Math.sin(u * Math.PI);
    });
    renderer.render(scene, camera);
  }
  function dispose() {
    restoreGrid();
    const geometries = new Set<T.BufferGeometry>(),
      mats = new Set<T.Material>();
    scene.traverse((o) => {
      if (
        o instanceof T.Mesh ||
        o instanceof T.Sprite ||
        o instanceof T.Points ||
        o instanceof T.LineSegments
      ) {
        geometries.add(o.geometry);
        mats.add(o.material);
        if (o instanceof T.InstancedMesh) o.dispose();
      }
    });
    geometries.forEach((g) => g.dispose());
    mats.forEach((m) => {
      if ('map' in m && m.map instanceof T.Texture) m.map.dispose();
      m.dispose();
    });
    materials.forEach((m) => m.dispose());
    renderer.dispose();
  }
  return { draw, dispose, introduce, dress };
}
