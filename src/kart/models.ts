import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Race } from './race';
import { buildDriver, type Mood } from './drivers';
import { boosts, buildBody, buildWheels } from './karts';
import { blush, gold, ink, sculpt, snow } from './sculpt';

const trim = [
  '#accaff',
  '#fff1cc',
  '#ff7836',
  '#fffafa',
  '#ff2348',
  '#ffcf65',
  '#1c1a24',
  '#eee5d9',
  '#8fe7ff',
  '#3874ff',
  '#ffee63',
];

export function buildKart(c: Race['cars'][number]) {
  const color = c.def.color,
    a = trim[c.id];
  const model = new T.Group();
  const wheels = buildWheels(c.id, color, a);
  model.add(buildBody(c.id, color, a), ...wheels);
  const driver = buildDriver(c.id);
  model.add(driver.rider);
  const [core, outer, spark] = boosts[c.id];
  // Share one exhaust mesh and scale along its local Z axis.
  const exhaust = sculpt();
  for (const side of [-1, 1])
    for (const inner of [true, false]) {
      exhaust.add(
        new T.ConeGeometry(inner ? 0.12 : 0.174, 1, 10),
        inner ? core : outer,
        side * 0.56,
        0,
        inner ? -0.29 : -0.5,
        1,
        inner ? 0.58 : 1,
        1,
        0,
        -Math.PI / 2,
      );
    }
  const trail = exhaust.bake(
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.73,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  trail.position.set(0, 0.49, -1.803);
  model.add(trail);
  const sparkGeo = new T.BufferGeometry();
  const sparks = new T.Points(
    sparkGeo,
    new T.PointsMaterial({ size: 0.092, color: gold, transparent: true, opacity: 0.93, depthWrite: false }),
  );
  const points = new T.BufferAttribute(new Float32Array(24 * 3), 3);
  sparkGeo.setAttribute('position', points);
  sparks.frustumCulled = false;
  model.add(sparks);
  // 표정 우선순위: 우승 > 피격 > 부스터 > 드리프트 > 기본
  function mood(time: number): Mood {
    if (c.finish) return 4;
    if (c.falling || c.slow > time) return 3;
    if (c.boost > time) return 2;
    return c.drift ? 1 : 0;
  }
  function animate(time: number, force?: Mood) {
    const boost = c.boost > time,
      hit = c.slow > time;
    driver.pose(force ?? mood(time), c.steer * 0.045 + c.drift * 0.35, -c.drift * 0.1 + c.steer * 0.004, time);
    for (const wheel of wheels) {
      wheel.rotation.x = c.d / 0.466;
      if (wheel.position.z > 0) wheel.rotation.y = c.steer * 0.035 + c.drift * 0.17;
    }
    {
      trail.visible = c.v > 1;
      trail.scale.set(1, 1, (boost ? 3.9 : hit ? 0.13 : 0.39) * (1 + 0.17 * Math.sin(53 * time + c.id)));
    }
    sparks.visible = !!c.drift || boost || hit;
    if (sparks.visible) {
      sparks.material.color.set(hit ? '#ff326b' : boost ? spark : gold);
      for (let i = 0; i < 24; i++) {
        const phase = (i * 0.379 + time * 2.7) % 1;
        points.setXYZ(
          i,
          (i % 2 ? 1 : -1) * (0.97 + phase * 0.32),
          0.13 + (Math.sin(Math.PI * phase) * 0.48 * (i % 5)) / 5,
          -1.13 - phase * (boost ? 5 : 2.2),
        );
      }
      points.needsUpdate = true;
    }
  }
  function suit(tile: HTMLCanvasElement) {
    const map = new T.CanvasTexture(tile);
    map.colorSpace = T.SRGBColorSpace;
    map.magFilter = T.NearestFilter;
    const cloth = new T.MeshStandardMaterial({ map, roughness: 0.65 });
    const jacket = new T.Mesh(new T.SphereGeometry(1, 16, 10), cloth);
    jacket.scale.set(0.485, 0.515, 0.395);
    jacket.position.set(0, 1.3, -0.3);
    driver.rider.add(jacket);
    // 방송 썸네일 패턴은 좌석 등판에도 붙여 추적 시점에서 보이게 한다.
    const back = new T.Mesh(new RoundedBoxGeometry(0.8, 0.66, 0.04, 1, 0.018), cloth);
    back.position.set(0, 1.12, -0.85);
    back.rotation.x = -0.12;
    model.add(back);
  }
  return { model, animate, suit };
}

export function buildKkuro() {
  const { orb, spike, panel, bake } = sculpt();
  const coal = '#302535',
    red = '#ff2f48';
  orb(coal, 0, 0, 0, 1.34, 1.13, 1.07);
  for (const s of [-1, 1]) {
    spike(coal, 0.838 * s, 0.969, 0, 0.481, 0.99, -s * 0.31);
    spike('#e76f69', 0.854 * s, 1.039, 0.188, 0.265, 0.609, -s * 0.31);
    orb(coal, s * 0.736, -0.789, 0.589, 0.461, 0.406, 0.517);
    for (let i = -1; i <= 1; i++) orb(blush, s * 0.74 + i * 0.123, -0.691, 1.058, 0.055, 0.083, 0.067);
  }
  orb(red, -0.502, 0.16, 0.959, 0.166, 0.237, 0.088, -0.275);
  orb(snow, -0.532, 0.23, 1.04, 0.058, 0.086, 0.033);
  for (const s of [-1, 1]) panel('#eee4df', 0.493, 0.147, 1.011, 0.43, 0.092, 0.097, s * 0.831);
  panel(ink, 0, 0.023, 1.094, 0.172, 0.107, 0.082);
  for (const s of [-1, 1]) panel(snow, s * 0.112, -0.099, 1.085, 0.275, 0.055, 0.054, s * 0.43);
  spike(coal, -0.223, 1.149, 0, 0.39, 0.886, 0.67);
  return bake();
}
