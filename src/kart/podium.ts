import * as T from 'three';
import { buildKart } from './models';
import type { Race } from './race';

type Car = Race['cars'][number];

// 시상식: 1~3위 전용 카트와 캐릭터를 단상 위에 우승 표정·모션으로 렌더링한다.
export function mountPodium(canvas: HTMLCanvasElement, top: Car[]) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(canvas.width, canvas.height, false);
  renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = new T.Scene();
  const sun = new T.DirectionalLight(0xffedde, 2.4);
  sun.position.set(6, 18, 14);
  scene.add(sun, new T.HemisphereLight(0xffffff, 0xb59cff, 1.8));
  const camera = new T.PerspectiveCamera(30, canvas.width / canvas.height, 0.1, 100);
  camera.position.set(0, 6.4, 17.5);
  camera.lookAt(0, 3.0, 0);
  // 단상: 가운데 1위, 왼쪽 2위, 오른쪽 3위
  const slots = [
    { x: 0, h: 2.4, color: '#ffcf4a' },
    { x: -6.4, h: 1.5, color: '#cfd8ea' },
    { x: 6.4, h: 0.9, color: '#e09a5f' },
  ];
  const karts = top.map((car, rank) => {
    const { x, h, color } = slots[rank];
    const block = new T.Mesh(new T.BoxGeometry(5.6, h, 4.6), new T.MeshStandardMaterial({ color: '#2b2550', roughness: 0.6 }));
    block.position.set(x, h / 2, 0);
    const band = new T.Mesh(new T.BoxGeometry(5.7, 0.28, 4.7), new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35 }));
    band.position.set(x, h - 0.14, 0);
    scene.add(block, band);
    const k = buildKart(car);
    k.model.position.set(x, h, 0);
    k.model.scale.setScalar(rank ? 1.25 : 1.42);
    scene.add(k.model);
    return { ...k, rank };
  });
  let handle = 0;
  const t0 = performance.now();
  function frame(now: number) {
    const t = (now - t0) / 1000;
    for (const k of karts) {
      k.model.rotation.y = 0.35 * Math.sin(t * 0.9 + k.rank * 1.7);
      k.animate(t + k.rank * 0.37, 4);
    }
    renderer.render(scene, camera);
    handle = requestAnimationFrame(frame);
  }
  handle = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(handle);
    const geos = new Set<T.BufferGeometry>(),
      mats = new Set<T.Material>();
    scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Points) {
        geos.add(o.geometry);
        mats.add(o.material as T.Material);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    renderer.dispose();
  };
}
