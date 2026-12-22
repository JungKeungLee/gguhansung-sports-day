import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const ink = '#171429',
  snow = '#fff9ec',
  gold = '#ffbf34',
  blush = '#ff9489',
  skin = '#ffe2cf',
  chrome = '#d8deef';

// 모든 카트·드라이버가 하나의 정점 색 재질을 공유해 상태 전환을 줄인다.
let shared: T.MeshStandardMaterial | null = null;
export function clay() {
  if (!shared) shared = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.12, roughness: 0.46 });
  return shared;
}

// 고정 부품을 정점 색 메시 하나로 합친다.
export function sculpt() {
  const pieces: T.BufferGeometry[] = [];
  function add(
    g: T.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    w = 1,
    h = 1,
    l = 1,
    rz = 0,
    rx = 0,
    ry = 0,
  ) {
    const geo = g.index ? g.toNonIndexed() : g;
    if (geo !== g) g.dispose();
    geo.scale(w, h, l).rotateZ(rz).rotateX(rx).rotateY(ry).translate(x, y, z);
    geo.deleteAttribute('uv');
    const rgb = new T.Color(color);
    const arr = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < arr.length; i += 3) rgb.toArray(arr, i);
    geo.setAttribute('color', new T.BufferAttribute(arr, 3));
    pieces.push(geo);
  }
  function orb(c: string, x: number, y: number, z: number, w: number, h: number, l: number, rz = 0, rx = 0, ry = 0) {
    const size = Math.max(w, h, l);
    const seg = size < 0.12 ? [8, 6] : size < 0.3 ? [12, 8] : size < 0.6 ? [16, 11] : [20, 14];
    add(new T.SphereGeometry(1, seg[0], seg[1]), c, x, y, z, w, h, l, rz, rx, ry);
  }
  function panel(c: string, x: number, y: number, z: number, w: number, h: number, l: number, rz = 0, rx = 0, ry = 0) {
    add(
      Math.min(w, h, l) < 0.1 ? new T.BoxGeometry() : new RoundedBoxGeometry(1, 1, 1, 1, 0.16),
      c,
      x,
      y,
      z,
      w,
      h,
      l,
      rz,
      rx,
      ry,
    );
  }
  function spike(c: string, x: number, y: number, z: number, r: number, h: number, rz = 0, rx = 0, ry = 0) {
    add(new T.ConeGeometry(1, 1, 10), c, x, y, z, r, h, r, rz, rx, ry);
  }
  // 원기둥: 기본 축은 Y
  function tube(c: string, x: number, y: number, z: number, r: number, h: number, rz = 0, rx = 0, ry = 0, seg = 14, r2 = r) {
    add(new T.CylinderGeometry(r2, r, h, seg), c, x, y, z, 1, 1, 1, rz, rx, ry);
  }
  // 원환(부분 원환): 기본 평면은 XY, 각도는 +X에서 시작
  function ring(c: string, x: number, y: number, z: number, r: number, t: number, rz = 0, rx = 0, ry = 0, arc = Math.PI * 2) {
    add(new T.TorusGeometry(r, t, 6, Math.max(8, Math.round((arc / Math.PI) * 10)), arc), c, x, y, z, 1, 1, 1, rz, rx, ry);
  }
  function bake(material: T.Material = clay()) {
    const merged = mergeGeometries(pieces);
    pieces.forEach((g) => g.dispose());
    pieces.length = 0;
    return new T.Mesh(merged, material);
  }
  return { add, orb, panel, spike, tube, ring, bake };
}
export type Sculpt = ReturnType<typeof sculpt>;
