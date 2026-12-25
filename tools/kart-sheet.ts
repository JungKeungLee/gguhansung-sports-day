// 개발용: 카트·드라이버 디자인 시트와 로비 이미지 렌더 (배포 빌드에 포함되지 않음)
// ?mode=sheet&id=0  → 멤버 1명: 정면·측면·후면·3/4 + 표정 5종
// ?mode=grid        → 11명 3/4 시점 (로비 drivers.webp 와 같은 배치: 4열 × 3행, 칸 290×240)
// ?mode=all         → 11명 × (정면·측면·후면)
import * as T from 'three';
import { CHARACTERS } from '../src/game/characters';
import { buildKart } from '../src/kart/models';
import type { Mood } from '../src/kart/drivers';

const q = new URLSearchParams(location.search);
const mode = q.get('mode') ?? 'sheet';
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: mode === 'grid', preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.outputColorSpace = T.SRGBColorSpace;
const scene = new T.Scene();
const sun = new T.DirectionalLight(0xffedde, 2.3);
sun.position.set(8, 20, 14);
scene.add(sun, new T.HemisphereLight(0xffffff, 0xb6a6ff, 1.9));
function car(id: number, mood: Mood = 0) {
  const c = { id, def: CHARACTERS[id], d: 0, x: 0, v: 0, steer: 0, drift: 0, boost: 0, slow: 0, finish: 0, falling: false } as any;
  const k = buildKart(c);
  k.animate(0.3, mood);
  return k.model;
}
const views: [number, number, number][] = [
  [0, 1.2, 8], // 정면
  [8, 1.2, 0], // 측면
  [0, 1.4, -8], // 후면
  [5.5, 3.2, 5.5], // 3/4
];
function shot(model: T.Object3D, x: number, y: number, w: number, h: number, eye: [number, number, number], look = new T.Vector3(0, 1.25, 0), fov = 30) {
  scene.add(model);
  const cam = new T.PerspectiveCamera(fov, w / h, 0.1, 100);
  cam.position.set(...eye);
  cam.lookAt(look);
  renderer.setViewport(x, canvas.height - y - h, w, h);
  renderer.setScissor(x, canvas.height - y - h, w, h);
  renderer.setScissorTest(true);
  renderer.render(scene, cam);
  scene.remove(model);
}
if (mode === 'sheet') {
  const id = +(q.get('id') ?? 0);
  renderer.setSize(1600, 760, false);
  renderer.setClearColor('#2a2546');
  renderer.clear();
  const m = car(id);
  views.forEach((v, i) => shot(m, i * 400, 0, 400, 400, v));
  ([0, 1, 2, 3, 4] as Mood[]).forEach((mood, i) => {
    const face = car(id, mood);
    shot(face, i * 320, 420, 320, 340, [0, 2.45, 3.2], new T.Vector3(0, 2.3, 0), 28);
  });
} else if (mode === 'grid') {
  document.body.style.background = 'transparent';
  renderer.setSize(1160, 720, false);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  for (let id = 0; id < 11; id++) shot(car(id), (id % 4) * 290, Math.floor(id / 4) * 240, 290, 240, [5.2, 3.5, 5.6], new T.Vector3(0, 1.2, 0.2), 33);
} else {
  renderer.setSize(1500, 11 * 220, false);
  renderer.setClearColor('#2a2546');
  renderer.clear();
  for (let id = 0; id < 11; id++) {
    const m = car(id);
    [views[0], views[1], views[2], views[3]].forEach((v, i) => shot(m, i * 375, id * 220, 375, 220, v));
  }
}
(window as any).__ready = true;
