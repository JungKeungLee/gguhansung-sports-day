import { CatmullRomCurve3, Vector3 } from 'three';

export const lap = 1200;
// Sample the same arc-length centre line for tyre physics and road geometry.
const routes = [
  [
    [0, 0],
    [100, 0],
    [172, 52],
    [158, 114],
    [72, 145],
    [100, 232],
    [24, 277],
    [-90, 252],
    [-130, 168],
    [-67, 109],
    [-116, 32],
  ],
  [
    [0, 0],
    [135, 0],
    [178, 62],
    [100, 104],
    [58, 162],
    [158, 202],
    [122, 290],
    [-6, 272],
    [-76, 203],
    [-42, 140],
    [-142, 90],
    [-112, 10],
  ],
  [
    [0, 0],
    [104, 0],
    [162, 61],
    [120, 132],
    [180, 218],
    [90, 294],
    [-17, 239],
    [-78, 298],
    [-169, 228],
    [-111, 146],
    [-152, 57],
    [-65, 56],
  ],
  [
    [0, 0],
    [129, 0],
    [165, 64],
    [45, 117],
    [160, 198],
    [130, 273],
    [34, 245],
    [-32, 294],
    [-119, 225],
    [-64, 166],
    [-163, 96],
    [-107, 15],
  ],
];
export function track(map: number) {
  const route = routes[map];
  const raw = new CatmullRomCurve3(
    route.map(
      ([x, z], i) => new Vector3(x, Math.sin((i * Math.PI * 4) / route.length) * [5, 15, 9, 12][map], z),
    ),
    true,
  );
  // Round off hairpins before offsetting by the widest road's half-width.
  const knots = raw.getSpacedPoints(240).slice(0, 240);
  const spline = new CatmullRomCurve3(
    knots.map((_, i) => {
      const p = new Vector3();
      for (let k = -14; k <= 14; k++) p.addScaledVector(knots[(i + k + 240) % 240], (15 - Math.abs(k)) / 225);
      return p;
    }),
    true,
  );
  spline.arcLengthDivisions = 2400;
  spline.updateArcLengths();
  const scale = lap / spline.getLength();
  const line = Array.from({ length: lap }, (_, i) => spline.getPointAt(i / lap).multiplyScalar(scale));
  const index = (i: number) => ((i % lap) + lap) % lap;
  const tangent = line.map((_, i) =>
    line[index(i + 1)]
      .clone()
      .sub(line[index(i - 1)])
      .normalize(),
  );
  const curves = tangent.map((_, i) =>
    Math.max(-1, Math.min(1, tangent[index(i - 10)].clone().cross(tangent[index(i + 10)]).y * 2.4)),
  );
  function frame(d: number, x = 0, y = 0) {
    const i = Math.floor(d),
      a = index(i),
      b = index(i + 1);
    const p = line[a].clone().lerp(line[b], d - i);
    const f = tangent[a].clone().lerp(tangent[b], d - i);
    const angle = Math.atan2(f.x, f.z);
    p.x += x * Math.cos(angle);
    p.z -= x * Math.sin(angle);
    p.y += y;
    return { p, angle, pitch: -Math.asin(f.y) };
  }
  return { frame, bend: (d: number) => curves[index(Math.floor(d))] };
}
