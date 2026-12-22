import * as T from 'three';
import { assetUrl } from '../game/images';
import { Rng } from '../game/rng';
import { courses, lap, type Race } from './race';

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
  const path = new T.CatmullRomCurve3(
    Array.from({ length: 180 }, (_, i) => {
      const a = (i * Math.PI) / 90;
      const r = 113 + (race.map === 3 ? 12 : 16) * Math.sin(a * course.turns);
      return new T.Vector3(Math.cos(a) * r, 3 * Math.sin(a * 2), Math.sin(a) * r * 0.88);
    }),
    true,
  );
  path.arcLengthDivisions = 900;
  function frame(d: number, x = 0, y = 0) {
    const u = (((d % lap) + lap) % lap) / lap;
    const p = path.getPointAt(u),
      f = path.getTangentAt(u);
    const angle = Math.atan2(f.x, f.z);
    p.x += x * Math.cos(angle);
    p.z -= x * Math.sin(angle);
    p.y += y;
    return { p, angle };
  }
  const box = new T.BoxGeometry(),
    wheel = new T.CylinderGeometry(1, 1, 1, 16);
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
  surface.fillStyle = ['#251735', '#201337', '#095178', '#731928'][race.map];
  surface.fillRect(0, 0, 512, 512);
  surface.strokeStyle = neon;
  surface.globalAlpha = 0.38;
  if (race.map === 0) {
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
        surface.lineTo(x + j * 9, y + rng.range(-1, 1) * (race.map === 2 ? 3 : 15));
      surface.stroke();
    }
  }
  const floorTex = new T.CanvasTexture(tile);
  floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping;
  floorTex.repeat.set(24, 24);
  floorTex.colorSpace = T.SRGBColorSpace;
  const floor = new T.Mesh(new T.PlaneGeometry(940, 940), new T.MeshBasicMaterial({ map: floorTex }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -6;
  scene.add(floor);
  const parts = new Map<string, T.Matrix4[]>();
  function block(d: number, x: number, y: number, w: number, h: number, l: number, color: string) {
    const { p, angle } = frame(d, x, y);
    const m = new T.Matrix4()
      .makeRotationY(angle)
      .scale(new T.Vector3(w, h, l))
      .setPosition(p);
    if (!parts.has(color)) parts.set(color, []);
    parts.get(color)!.push(m);
  }
  // Continuous road strips follow both the elevation and the inside of tight bends.
  function strip(x: number, w: number, h: number, color: string) {
    const points: number[] = [],
      indices: number[] = [];
    for (let i = 0; i <= 720; i++) {
      for (const side of [-1, 1]) points.push(...frame(i, x + (side * w) / 2, h).p.toArray());
      const j = i * 2;
      if (i) indices.push(j - 2, j, j - 1, j - 1, j, j + 1);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    geo.setIndex(indices);
    scene.add(new T.Mesh(geo, paint(color)));
  }
  strip(0, 17, 0, course.road);
  for (const sign of [-1, 1]) {
    strip(sign * 7, 0.14, 0.024, white);
    strip(sign * 8, 0.95, 0.02, dark);
    for (let i = 0; i < 720; i += 3) {
      block(i, sign * 7.48, 0.045, 0.7, 0.08, 3.35, i % 6 ? white : neon);
      block(i, sign * 8.36, 0.46, 0.4, 0.92, 4.6, '#322944');
      block(i, sign * 8.36, 1, 0.45, 0.15, 4.6, neon);
      if (i % 12 === 0) block(i, sign * 2.42, 0.025, 0.11, 0.04, 3, '#91899e');
      if (i % 24 === 0) {
        block(i, sign * 8.48, 3, 0.2, 6, 0.2, dark);
        block(i, sign * 8.48, 5, 0.23, 2, 0.24, white);
      }
    }
  }
  for (let i = 0; i < 32; i++) {
    for (let j = 0; j < 3; j++)
      block(j * 0.5, (i - 15.5) * 0.5, 0.05, 0.51, 0.08, 0.55, (i + j) % 2 ? dark : white);
  }
  for (const d of [0, 180, 360, 540]) {
    for (const side of [-1, 1]) block(d, side * 8, 4, 0.85, 8, 0.85, neon);
    block(d, 0, 8, 17, 1.8, 0.9, dark);
    block(d, 0, 8.95, 17, 0.12, 1, neon);
    const { p, angle } = frame(d, 0, 8);
    const label = document.createElement('canvas');
    label.width = 1024;
    label.height = 112;
    const ctx = label.getContext('2d')!;
    ctx.fillStyle = white;
    ctx.font = 'italic 900 78px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(d === 0 ? '▚  FINISH  ▚' : d === 360 ? '★  ITEM ZONE  ★' : 'GGUHANSUNG  GP', 512, 86);
    const tex = new T.CanvasTexture(label);
    tex.colorSpace = T.SRGBColorSpace;
    const banner = new T.Mesh(
      new T.PlaneGeometry(16, 1.75),
      new T.MeshBasicMaterial({ map: tex, transparent: true }),
    );
    banner.position.copy(p);
    banner.rotation.y = angle + Math.PI;
    banner.translateZ(0.47);
    scene.add(banner);
  }
  for (let i = 0; i < 720; i += 6) {
    const height = rng.range(10, 40),
      x = rng.range(27, 60);
    if (race.map === 2 && i % 18) continue;
    block(i, x, height / 2 - 9, 10, height, 10, '#201735');
    block(i, x, height - 9, 10.2, 0.55, 10.2, i % 12 ? neon : cyan);
    for (let j = 0; j < height - 10; j += 3)
      block(i, x - 5.05, j, 0.1, 0.5, 7, rng.pick([neon, '#67447c', '#9670a9']));
  }
  for (const [color, list] of parts) {
    const mesh = new T.InstancedMesh(box, paint(color), list.length);
    list.forEach((m, i) => mesh.setMatrixAt(i, m));
    scene.add(mesh);
  }
  const loader = new T.TextureLoader();
  const sparks = new T.BufferGeometry();
  const particles = [];
  for (let i = 0; i < 2400; i++)
    particles.push(rng.range(-155, 155), rng.range(-4, 46), rng.range(-155, 155));
  sparks.setAttribute('position', new T.Float32BufferAttribute(particles, 3));
  scene.add(new T.Points(sparks, new T.PointsMaterial({ color: neon, size: 0.19 })));
  const items = [-5, -2.5, 0, 2.5, 5].map((x) => {
    const m = new T.Mesh(box, paint('#ffe447'));
    m.position.copy(frame(360, x, 1.6).p);
    m.scale.setScalar(1.1);
    scene.add(m);
    return m;
  });
  const cars = race.cars.map((c) => {
    const model = new T.Group();
    scene.add(model);
    function part(
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      l: number,
      color: string,
      round = false,
    ) {
      const m = new T.Mesh(round ? wheel : box, paint(color, color !== cyan && color !== white));
      m.position.set(x, y, z);
      m.scale.set(w, h, l);
      if (round) m.rotation.z = Math.PI / 2;
      model.add(m);
      return m;
    }
    part(0, 0.44, 0, 1.95, 0.38, 3, dark);
    part(0, 0.78, 0.05, 1.83, 0.55, 2.85, c.def.color);
    part(0, 1, 0.98, 1.87, 0.3, 1.24, c.def.color).rotation.x = 0.18;
    part(0, 0.9, -0.32, 1.36, 0.6, 1.1, dark);
    part(0, 1.42, -1.33, 2.42, 0.16, 0.52, c.def.color);
    part(0, 1.43, -1.61, 2.2, 0.07, 0.07, white);
    const jets = [];
    for (const side of [-1, 1]) {
      part(0.7 * side, 1.16, -1.33, 0.12, 0.5, 0.13, dark);
      part(0.63 * side, 0.81, -1.41, 0.48, 0.14, 0.14, '#ff153c');
      part(0.65 * side, 0.72, 1.55, 0.44, 0.21, 0.15, white);
      for (const z of [-0.97, 0.97]) {
        part(side * 0.97, 0.48, z, 0.48, 0.52, 0.48, '#101221', true);
        part(side * 1.242, 0.48, z, 0.26, 0.05, 0.26, c.def.color, true);
      }
      jets.push(part(side * 0.54, 0.48, -1.6, 0.2, 0.19, 1, cyan));
    }
    const shadow = new T.Mesh(
      new T.CircleGeometry(1, 20),
      new T.MeshBasicMaterial({ color: 0x050717, transparent: true, opacity: 0.54 }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(1.47, 1.98, 1);
    shadow.position.y = 0.12;
    model.add(shadow);
    const tex = loader.load(assetUrl('portraits/' + c.def.id + '.webp'));
    tex.colorSpace = T.SRGBColorSpace;
    const driver = new T.Sprite(new T.SpriteMaterial({ map: tex, alphaTest: 0.05 }));
    driver.position.set(0, 1.92, -0.12);
    driver.scale.set(2.32, 2.32, 1);
    model.add(driver);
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
    return { model, c, jets, name, shield };
  });
  let lastTime = -1,
    anchor = 0,
    offset = 0;
  function draw(id: number, high: boolean, snap = false, auto = false) {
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
    const pos = frame(anchor - (high ? 18 : 11), offset, high ? 18 : auto ? 9 : 6.7).p;
    const look = frame(anchor + (high ? 1 : 4), offset * 0.72, 1).p;
    camera.position.copy(pos);
    camera.lookAt(look);
    floorTex.offset.y = race.map === 2 ? race.time * 0.045 : 0;
    for (const m of items) m.rotation.set(0.65, race.time * 2, 0.65);
    for (const { model, c, jets, name, shield } of cars) {
      shield.visible = c.shield > race.time;
      model.visible =
        (!c.finish || (snap && c.id === id) || race.time - c.finish < 0.1) && c.d > anchor - (high ? 13 : 6);
      if (!model.visible) continue;
      const { p, angle } = frame(c.d, c.x);
      model.position.copy(p);
      model.rotation.y = angle + 0.22 * c.drift + c.steer * 0.025;
      model.rotation.z = c.slow > race.time ? 0.13 * Math.sin(25 * race.time) : -0.052 * c.drift;
      name.visible = c.id === id || Math.abs(c.d - anchor) < (high ? 13 : 19);
      name.scale.set(c.id === id ? 3.1 : 2.45, c.id === id ? 0.76 : 0.6, 1);
      name.position.y = c.id === id ? 3.85 : 3.5;
      for (const jet of jets) {
        const len = c.boost > race.time ? 2.5 + Math.sin(43 * race.time) * 0.48 : c.drift ? 0.7 : 0.06;
        jet.scale.z = len;
        jet.position.z = -1.54 - len / 2;
        jet.material = paint(c.shield > race.time ? '#af89ff' : c.boost > race.time ? cyan : '#ffbc48');
      }
    }
    renderer.render(scene, camera);
  }
  function dispose() {
    const geometries = new Set<T.BufferGeometry>(),
      mats = new Set<T.Material>();
    scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Sprite || o instanceof T.Points) {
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
  return { draw, dispose };
}
