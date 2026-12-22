import { CubicBezierCurve3, CatmullRomCurve3, Vector3 } from 'three';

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
  const start = [165, 435, 720, 423][map],
    span = 175,
    end = start + span;
  // Keep both road surfaces coplanar wherever their widths overlap.
  // Ease the grade into this section to avoid a step under the wheels.
  const level = (line[start].y + line[end].y) / 2;
  for (let i = start - 85; i <= end + 85; i++) {
    const blend = Math.max(0, start - i, i - end) / 85;
    line[i].y = level + (line[i].y - level) * blend * blend * (3 - 2 * blend);
  }
  const tangent = line.map((_, i) =>
    line[index(i + 1)]
      .clone()
      .sub(line[index(i - 1)])
      .normalize(),
  );
  const curves = tangent.map((_, i) =>
    Math.max(-1, Math.min(1, tangent[index(i - 10)].clone().cross(tangent[index(i + 10)]).y * 2.4)),
  );
  // One progress coordinate for both roads, with real arc length on the bypass.
  const curve = new CubicBezierCurve3(
    line[start],
    line[start].clone().addScaledVector(tangent[start], 39),
    line[end].clone().addScaledVector(tangent[end], -39),
    line[end],
  );
  const path = curve.getSpacedPoints(span);
  const length = curve.getLength();
  const width = (d: number, limit: number) => {
    const t = Math.min(1, Math.max(0, Math.min(d - start, end - d) / 52));
    return limit - (limit - 4.5) * t * t * (3 - 2 * t);
  };
  const direction = path.map((_, i) =>
    i === 0
      ? tangent[start]
      : i === span
        ? tangent[end]
        : path[i + 1]
            .clone()
            .sub(path[i - 1])
            .normalize(),
  );
  const away = path.map((p, i) => p.distanceTo(line[i + start]));
  function frame(d: number, x = 0, y = 0, shortcut = false) {
    const u = index(d),
      s = u - start;
    const cut = shortcut && s >= 0 && s < span;
    const points = cut ? path : line,
      dirs = cut ? direction : tangent;
    const pos = cut ? s : u,
      a = Math.floor(pos),
      b = cut ? a + 1 : (a + 1) % lap,
      fraction = pos - a;
    const p = points[a].clone().lerp(points[b], fraction);
    const v = dirs[a],
      w = dirs[b];
    const angle = Math.atan2(v.x + (w.x - v.x) * fraction, v.z + (w.z - v.z) * fraction);
    p.x += x * Math.cos(angle);
    p.z -= x * Math.sin(angle);
    p.y += y;
    return { p, angle, pitch: -Math.asin(v.y + (w.y - v.y) * fraction) };
  }
  return {
    frame,
    bend: (d: number) => curves[index(Math.floor(d))],
    cut: { start, end, span, length, width, away, ratio: span / length },
  };
}
