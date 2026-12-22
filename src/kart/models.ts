import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Race } from './race';

const ink = '#171429',
  snow = '#fff9ec',
  gold = '#ffbf34',
  blush = '#ff9489';
const hair = [
  '#8482ea',
  '#ffc8c6',
  '#302449',
  '#ffc252',
  '#20192a',
  '#572536',
  '#241a28',
  '#201d2b',
  '#73cdef',
  '#192563',
  '#252433',
];
const trim = [
  '#accaff',
  '#fff1cc',
  '#ff7836',
  '#fffafa',
  '#ff2348',
  '#ffcf65',
  '#ffe226',
  '#eee5d9',
  '#8fe7ff',
  '#3874ff',
  '#ffee63',
];

// Bake fixed parts into one vertex-coloured mesh per joint.
function sculpt() {
  const pieces: T.BufferGeometry[] = [];
  function add(
    g: T.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    rz = 0,
    rx = 0,
    ry = 0,
  ) {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.scale(w, h, l).rotateZ(rz).rotateX(rx).rotateY(ry).translate(x, y, z);
    geo.deleteAttribute('uv');
    const rgb = new T.Color(color);
    const arr = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < arr.length; i += 3) rgb.toArray(arr, i);
    geo.setAttribute('color', new T.BufferAttribute(arr, 3));
    pieces.push(geo);
  }
  const orb = sphere;
  function sphere(
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    rz = 0,
    rx = 0,
  ) {
    const size = Math.max(w, h, l);
    add(
      new T.SphereGeometry(1, size < 0.2 ? 8 : size < 0.45 ? 11 : 14, size < 0.2 ? 5 : size < 0.45 ? 7 : 10),
      c,
      x,
      y,
      z,
      w,
      h,
      l,
      rz,
      rx,
    );
  }
  function panel(
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    rz = 0,
    rx = 0,
    ry = 0,
  ) {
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
  function spike(c: string, x: number, y: number, z: number, r: number, h: number, rz = 0) {
    add(new T.ConeGeometry(1, 1, 8), c, x, y, z, r, h, r, rz);
  }
  function bake() {
    const merged = mergeGeometries(pieces);
    pieces.forEach((g) => g.dispose());
    return new T.Mesh(
      merged,
      new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.13, roughness: 0.41 }),
    );
  }
  return { add, orb, panel, spike, bake };
}

function head(id: number) {
  const { orb, panel, spike, add, bake } = sculpt();
  const h = hair[id],
    a = trim[id];
  orb(h, 0, 0.04, -0.12, 0.85, 0.83, 0.78);
  orb('#ffdabf', 0, -0.08, 0.16, 0.73, 0.69, 0.68);
  for (const s of [-1, 1]) {
    orb(ink, 0.296 * s, -0.12, 0.771, 0.105, 0.175, 0.058);
    orb(a, 0.296 * s, -0.18, 0.811, 0.065, 0.059, 0.019);
    orb(snow, 0.296 * s - 0.025, -0.057, 0.827, 0.036, 0.049, 0.019);
    orb(blush, s * 0.473, -0.276, 0.632, 0.102, 0.045, 0.035);
    orb(h, s * 0.659, -0.045, 0.38, 0.158, 0.52, 0.229, s * 0.19);
    orb(ink, s * 0.807, -0.085, 0, 0.119, 0.295, 0.29);
    orb(a, s * 0.883, -0.085, 0, 0.074, 0.203, 0.199);
    if (id === 10) add(new T.TorusGeometry(0.264, 0.023, 6, 20), ink, s * 0.296, -0.1, 0.832, 1, 1, 1);
    if ([1, 9].includes(id)) {
      spike(h, s * 0.513, 0.782, 0, 0.292, 0.62, -s * 0.38);
      spike(id === 1 ? blush : '#5a84ff', s * 0.53, 0.792, 0.137, 0.162, 0.394, -s * 0.38);
    }
    if ([0, 1, 4, 5, 8, 9].includes(id)) {
      orb(h, s * 0.619, -0.32, -0.49, 0.28, 0.66, 0.292, -s * 0.49, -0.39);
      orb(a, s * 0.56, 0.05, -0.478, 0.216, 0.217, 0.204);
    }
    if (id === 6) orb(h, s * 0.71, 0.32, -0.32, 0.32, 0.33, 0.33);
  }
  if (id === 10) panel(ink, 0, -0.079, 0.84, 0.135, 0.036, 0.04);
  orb('#902b49', 0, -0.345, 0.779, 0.075, 0.042, 0.025);
  for (let i = -2; i <= 2; i++)
    orb(
      h,
      i * 0.235,
      0.41 - Math.abs(i) * 0.037,
      0.585 - Math.abs(i) * 0.041,
      0.217,
      0.375,
      0.2,
      -0.29 + i * 0.1,
    );
  for (let i = -2; i <= 2; i++)
    orb(h, i * 0.257, -0.21, -0.69 + Math.abs(i) * 0.07, 0.24, 0.48, 0.21, i * 0.09);
  if (id === 0 || id === 2) {
    orb('#232653', 0, 0.645, -0.02, 0.87, 0.382, 0.844, 0, id === 0 ? -0.18 : 0);
    orb(id === 2 ? snow : a, 0, 0.707, -0.02, 0.35, 0.339, 0.85);
    orb(h, 0, 0.6, 0.64, 0.81, 0.066, 0.54);
    if (id === 2) orb(a, 0, 0.69, -0.853, 0.125, 0.118, 0.04);
  } else if (id === 3) {
    orb('#e91f39', 0, 0.691, -0.02, 0.822, 0.53, 0.797);
    orb(snow, 0, 0.55, 0, 0.925, 0.183, 0.91);
    orb('#e91f39', 0.43, 0.911, -0.27, 0.548, 0.23, 0.381, -0.35);
    orb(snow, 0.835, 0.813, -0.394, 0.222, 0.222, 0.222);
  } else if (id === 7) {
    orb(snow, 0, 0.55, 0, 1.02, 0.087, 0.992);
    panel(snow, 0, 0.784, 0, 1.41, 0.544, 1.325);
    panel(ink, 0, 0.653, 0, 1.46, 0.156, 1.38);
  } else if ([4, 5, 6, 8].includes(id)) {
    const x = id === 6 ? 0 : 0.51;
    for (const s of [-1, 1]) orb(a, x + s * 0.21, 0.782, -0.25, 0.316, 0.135, 0.13, 0.52 * s);
    orb(a, x, 0.724, -0.25, 0.14, 0.146, 0.145);
  } else if (id === 10) {
    for (let i = 0; i < 5; i++)
      orb(
        snow,
        0.58 + Math.cos(i * 1.257) * 0.124,
        0.51 + Math.sin(i * 1.257) * 0.124,
        0.46,
        0.084,
        0.082,
        0.078,
      );
    orb(gold, 0.58, 0.51, 0.524, 0.074, 0.073, 0.066);
  }
  return bake();
}

export function buildKart(c: Race['cars'][number]) {
  const { orb, panel, add, bake } = sculpt();
  const color = c.def.color,
    a = trim[c.id];
  const model = new T.Group();
  panel(ink, 0, 0.38, 0, 2.02, 0.35, 3.02);
  panel(color, 0, 0.68, 0, 1.91, 0.63, 3.06);
  panel(ink, 0, 0.99, -0.2, 1.44, 0.48, 1.53);
  panel(color, 0, 0.855, 1.19, 1.66, 0.41, 1.3, 0, 0.22);
  panel(a, 0, 1.061, 1.28, 0.237, 0.073, 1.14, 0, 0.222);
  panel(ink, 0, 0.684, 1.801, 0.268, 0.242, 0.101, Math.PI / 4);
  panel(a, 0, 0.684, 1.86, 0.16, 0.16, 0.046, Math.PI / 4);
  panel(ink, 0, 0.36, 1.676, 2.28, 0.19, 0.482);
  panel(a, 0, 0.452, 1.804, 1.934, 0.072, 0.235);
  orb(color, 0, 1.37, -0.19, 0.48, 0.561, 0.411);
  panel(a, 0, 1.638, -0.202, 1, 0.158, 0.769);
  add(new T.TorusGeometry(0.359, 0.06, 6, 16), ink, 0, 1.32, 0.561, 1, 1, 1, 0, -0.7);
  const wheels: T.Mesh[] = [];
  const wing = 1.29 + 0.085 * (c.id % 3);
  panel(ink, 0, wing, -1.414, 2.52, 0.143, 0.52, 0, 0.11);
  panel(a, 0, wing + 0.06, -1.573, 2.413, 0.071, 0.149);
  for (const s of [-1, 1]) {
    orb(color, s * 0.427, 1.31, 0.112, 0.154, 0.164, 0.396, s * 0.3, 0.28);
    orb(snow, s * 0.314, 1.374, 0.437, 0.146, 0.149, 0.165);
    panel(color, s * 0.997, 0.76, -0.05, 0.335, 0.415, 1.16, s * 0.235);
    panel(a, s * 1.132, 0.646, -0.05, 0.09, 0.102, 1.193);
    panel(ink, 0.731 * s, 1.04, -1.36, 0.095, 0.632, 0.183, s * 0.23);
    panel(color, 1.191 * s, wing, -1.422, 0.14, 0.383, 0.72, s * 0.17, 0.18);
    panel('#ff1652', s * 0.612, 0.863, -1.532, 0.55, 0.166, 0.092, s * 0.189);
    panel('#fff2ab', s * 0.612, 0.867, -1.589, 0.406, 0.052, 0.026, s * 0.189);
    panel(ink, s * 0.674, 0.736, 1.755, 0.55, 0.174, 0.133, -s * 0.235);
    panel('#e3ffff', s * 0.674, 0.753, 1.83, 0.42, 0.083, 0.055, -s * 0.235);
    panel(a, s * 0.817, 0.875, 1.185, 0.095, 0.134, 1.07, 0, 0.209);
    panel(ink, s * 0.829, 0.483, 1.79, 0.348, 0.11, 0.128);
    panel(color, s * 1.03, 0.518, 1.66, 0.212, 0.212, 0.572, -s * 0.15, 0.23);
    for (let i = 0; i < 3; i++)
      panel('#575774', s * (0.171 + i * 0.131), 0.726, -1.558, 0.052, 0.202, 0.065, 0.23);
    add(
      new T.CylinderGeometry(0.231, 0.223, 0.373, 12),
      '#485060',
      s * 0.56,
      0.49,
      -1.597,
      1,
      1,
      1,
      0,
      Math.PI / 2,
    );
    add(new T.TorusGeometry(0.175, 0.036, 6, 16), a, s * 0.56, 0.49, -1.79, 1, 1, 1);
    {
      const w = sculpt();
      w.add(new T.CylinderGeometry(0.466, 0.466, 0.433, 18), '#0d1120', 0, 0, 0, 1, 1, 1, Math.PI / 2);
      w.add(new T.TorusGeometry(0.312, 0.044, 4, 16), a, 0.224 * s, 0, 0, 1, 1, 1, 0, 0, Math.PI / 2);
      for (let i = 0; i < 3; i++)
        w.panel('#ced3eb', s * 0.237, 0, 0, 0.064, 0.576, 0.075, 0, (Math.PI * i) / 3);
      w.orb(color, s * 0.266, 0, 0, 0.067, 0.106, 0.106);
      const back = w.bake();
      for (const z of [-1.03, 1.07]) {
        const wheel = z < 0 ? back : back.clone();
        wheel.position.set(s * 1.008, 0.481, z);
        wheels.push(wheel);
        model.add(wheel);
      }
    }
  }
  const driver = head(c.id);
  driver.position.set(0, 2.18, -0.176);
  model.add(bake(), driver);
  // Share one exhaust mesh and scale along its local Z axis.
  const exhaust = sculpt();
  for (const side of [-1, 1])
    for (const core of [true, false]) {
      exhaust.add(
        new T.ConeGeometry(core ? 0.12 : 0.174, 1, 10),
        core ? '#d6f6ff' : '#1599da',
        side * 0.56,
        0,
        core ? -0.29 : -0.5,
        1,
        core ? 0.58 : 1,
        1,
        0,
        -Math.PI / 2,
      );
    }
  const jet = exhaust.bake();
  jet.material.dispose();
  const trail = new T.Mesh(
    jet.geometry,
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
  function animate(time: number) {
    const boost = c.boost > time,
      hit = c.slow > time;
    driver.rotation.z = -c.drift * 0.17 + c.steer * 0.016;
    driver.rotation.y = 0.23 * c.drift + 0.039 * c.steer;
    driver.rotation.x = (boost ? 0.14 : 0) + Math.sin(time * 17) * 0.022;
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
      sparks.material.color.set(hit ? '#ff326b' : boost ? '#83fbff' : gold);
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
    jacket.scale.set(0.498, 0.572, 0.425);
    jacket.position.set(0, 1.37, -0.19);
    model.add(jacket);
    for (const side of [-1, 1]) {
      const sleeve = new T.Mesh(jacket.geometry, cloth);
      sleeve.position.set(side * 0.427, 1.31, 0.112);
      sleeve.scale.set(0.17, 0.18, 0.41);
      sleeve.rotation.set(0.28, 0, side * 0.3);
      model.add(sleeve);
    }
    // Matching livery is visible from both chase and reverse cameras.
    const hood = new T.Mesh(new RoundedBoxGeometry(1.03, 0.042, 0.86, 1, 0.018), cloth);
    hood.position.set(0, 1.116, 1.25);
    hood.rotation.x = 0.222;
    model.add(hood);
    const spoiler = new T.Mesh(new RoundedBoxGeometry(2.26, 0.18, 0.56, 1, 0.055), cloth);
    spoiler.rotation.x = 0.11;
    spoiler.position.set(0, wing + 0.036, -1.419);
    model.add(spoiler);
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
