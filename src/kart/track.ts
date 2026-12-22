import { CubicBezierCurve3, CatmullRomCurve3, Vector3 } from 'three';

export const lap = 1200;
// Sample the same arc-length centre line for tyre physics and road geometry.
const ROUTE5 = [
  [0, 0, 0],
  [180, 0, 0],
  [290, 50, 2],
  [300, 160, 8],
  [210, 230, 20],
  [90, 250, 32],
  [-40, 260, 32],
  [-170, 300, 20],
  [-250, 390, 8],
  [-200, 490, 6],
  [-130, 470, 4],
  [-80, 530, 2],
  [0, 500, 0],
  [40, 450, 0],
  [90, 370, 0],
  [90, 250, 0],
  [80, 130, 0],
  [-60, 110, 0],
  [-120, 40, 0],
  [-90, -10, 0],
];
const ROUTE6 = [
  [0, 0, 0],
  [90, 0, 0],
  [170, 0, 0],
  [250, 0, 0],
  [281, 9, -1.8],
  [290, 32, -3.5],
  [281, 55, -5.2],
  [250, 64, -7],
  [170, 54, -7],
  [90, 74, -7],
  [-30, 64, -7],
  [-61, 73, -8.8],
  [-70, 96, -10.5],
  [-61, 119, -12.2],
  [-30, 128, -14],
  [90, 138, -14],
  [170, 118, -14],
  [250, 128, -14],
  [281, 137, -15.8],
  [290, 160, -17.5],
  [281, 183, -19.2],
  [250, 192, -21],
  [170, 182, -21],
  [90, 202, -21],
  [-30, 192, -21],
  [-100, 200, -18],
  [-160, 160, -14],
  [-185, 96, -9],
  [-165, 30, -4],
  [-110, -8, -1],
  [-50, -6, 0],
];
// [x, z] 또는 [x, z, 높이(m)] — 높이를 지정한 코스는 고가·교차로를 직접 설계한다.
const routes: number[][][] = [
  [
    [0, 0],
    [110, 0],
    [165, 35],
    [150, 85],
    [195, 120],
    [250, 95],
    [300, 135],
    [255, 165],
    [300, 205],
    [255, 225],
    [205, 232],
    [155, 168],
    [100, 232],
    [45, 168],
    [5, 232],
    [30, 285],
    [-10, 320],
    [-70, 290],
    [-80, 240],
    [-120, 260],
    [-200, 225],
    [-125, 170],
    [-200, 120],
    [-135, 70],
    [-170, 30],
    [-120, 5],
    [-80, -5],
  ],

  [
    [0, 0],
    [150, 0],
    [200, 30],
    [200, 130],
    [210, 200],
    [245, 225],
    [280, 200],
    [290, 130],
    [290, 40],
    [330, 10],
    [380, 40],
    [385, 140],
    [400, 200],
    [435, 225],
    [470, 200],
    [475, 120],
    [470, 30],
    [450, -60],
    [360, -110],
    [250, -95],
    [140, -125],
    [20, -115],
    [-55, -85],
    [-75, -35],
    [-45, -3],
  ],
  [
    [-58, -120],
    [12, -257],
    [146, -212],
    [236, -103],
    [255, 37],
    [197, 167],
    [79, 245],
    [-63, 250],
    [-129, 155],
    [-36, 141],
    [64, 116],
    [113, 37],
    [96, -44],
    [35, -85],
    [-28, -73],
    [-58, -29],
    [-49, 15],
    [51, -12],
    [57, 32],
    [24, 75],
    [-39, 84],
    [-98, 40],
    [-112, -43],
  ],
  [
    [70, -70],
    [109, -84],
    [169, -98],
    [237, -98],
    [295, -79],
    [326, -43],
    [321, 0],
    [280, 37],
    [217, 58],
    [151, 62],
    [99, 57],
    [72, 55],
    [70, 70],
    [84, 109],
    [98, 169],
    [98, 237],
    [79, 295],
    [43, 326],
    [0, 321],
    [-37, 280],
    [-58, 217],
    [-62, 151],
    [-57, 99],
    [-55, 72],
    [-70, 70],
    [-109, 84],
    [-169, 98],
    [-237, 98],
    [-295, 79],
    [-326, 43],
    [-321, 0],
    [-280, -37],
    [-217, -58],
    [-151, -62],
    [-99, -57],
    [-72, -55],
    [-70, -70],
    [-84, -109],
    [-98, -169],
    [-98, -237],
    [-79, -295],
    [-43, -326],
    [0, -321],
    [37, -280],
    [58, -217],
    [62, -151],
    [57, -99],
    [55, -72],
  ],
  [
    [0, 0],
    [80, 0],
    [160, 0],
    [240, 0],
    [320, 0],
    [400, 0],
    [480, 0],
    [560, 0],
    [560, -80],
    [560, -160],
    [480, -160],
    [400, -160],
    [400, -80],
    [320, -80],
    [240, -80],
    [240, -160],
    [240, -240],
    [320, -240],
    [400, -240],
    [480, -240],
    [560, -240],
    [640, -240],
    [640, -320],
    [640, -400],
    [560, -400],
    [480, -400],
    [400, -400],
    [320, -400],
    [320, -320],
    [240, -320],
    [160, -320],
    [160, -240],
    [160, -160],
    [80, -160],
    [0, -160],
    [-80, -160],
    [-80, -80],
    [-80, 0],
  ],
  // 꾸한성 급행 철로: 8자 고가 교차, 철교와 역 터널
  ROUTE5,
  // 흙빛 병사 고분: 연속 헤어핀, 내리막 갱도와 붕괴 구간
  ROUTE6,
];
interface Layout {
  lap: number;
  width: number;
  rise: number;
  forks: number[][];
  zones: number[];
  danger: number[][];
  tunnel: number[][];
  jump: number;
  traps: number[];
}
export const layouts: Layout[] = [
  {
    lap: 1700,
    width: 0,
    rise: 5,
    forks: [[165, 175]],
    zones: [120, 560, 980, 1400],
    danger: [],
    tunnel: [],
    jump: -100,
    traps: [],
  },
  {
    lap: 1080,
    width: 2,
    rise: 8,
    forks: [],
    zones: [90, 420, 738],
    danger: [
      [222, 372],
      [678, 798],
    ],
    tunnel: [[456, 510]],
    jump: 894,
    traps: [186, 624, 810],
  },
  {
    lap: 1560,
    width: -1,
    rise: 16,
    forks: [
      [680, 165],
      [1040, 165],
    ],
    zones: [96, 500, 860, 1400],
    danger: [
      [180, 280],
      [1230, 1320],
    ],
    tunnel: [
      [340, 460],
      [880, 1000],
    ],
    jump: 560,
    traps: [240, 640, 1110, 1380],
  },
  {
    lap: 1800,
    width: 1,
    rise: 29,
    forks: [
      [580, 165],
      [1040, 165],
      [1480, 165],
    ],
    zones: [108, 470, 880, 1380, 1660],
    danger: [
      [300, 400],
      [790, 870],
      [1290, 1360],
    ],
    tunnel: [[900, 1010]],
    jump: 1700,
    traps: [250, 500, 1240, 1420],
  },
  {
    lap: 2100,
    width: 3,
    rise: 12,
    forks: [
      [440, 180],
      [800, 180],
      [1180, 180],
      [1580, 180],
    ],
    zones: [132, 400, 990, 1270, 1560, 1800],
    danger: [
      [640, 760],
      [1380, 1480],
      [1950, 2030],
    ],
    tunnel: [
      [1000, 1100],
      [1820, 1920],
    ],
    jump: 2040,
    traps: [186, 770, 1130, 1500, 1935],
  },
  {
    lap: 2400,
    width: -1,
    rise: 0,
    forks: [
      [1190, 250],
      [2110, 190],
    ],
    zones: [120, 600, 1120, 1640, 2040],
    danger: [
      [540, 680],
      [780, 980],
      [1560, 1620],
    ],
    tunnel: [
      [1470, 1550],
      [1990, 2080],
    ],
    jump: 1010,
    traps: [230, 720, 1180, 1700, 1960, 2350],
  },
  {
    lap: 2250,
    width: -2,
    rise: 0,
    forks: [
      [320, 150],
      [770, 140],
      [1240, 140],
    ],
    zones: [100, 560, 1000, 1450, 1850],
    danger: [
      [170, 250],
      [600, 700],
      [1040, 1130],
      [1460, 1560],
      [1700, 1790],
    ],
    tunnel: [
      [1580, 1690],
      [2020, 2110],
    ],
    jump: 1930,
    traps: [150, 640, 960, 1100, 1520, 1740, 2160],
  },
];
export function track(map: number) {
  const route = routes[map];
  const layout = layouts[map],
    { lap } = layout;
  const lift = route[0].length > 2;
  const raw = new CatmullRomCurve3(
    route.map(([x, z, y], i) =>
      new Vector3(x, lift ? y : Math.sin((i * Math.PI * 4) / route.length) * layout.rise, z),
    ),
    true,
  );
  // Round off hairpins before offsetting by the widest road's half-width.
  const knots = raw.getSpacedPoints(240).slice(0, 240);
  const radius = [8, 6, 9, 8, 5, 3, 3][map];
  const spline = new CatmullRomCurve3(
    knots.map((_, i) => {
      const p = new Vector3();
      for (let k = -radius; k <= radius; k++)
        p.addScaledVector(knots[(i + k + 240) % 240], (radius + 1 - Math.abs(k)) / (radius + 1) ** 2);
      return p;
    }),
    true,
  );
  spline.arcLengthDivisions = 2400;
  spline.updateArcLengths();
  const scale = lap / spline.getLength();
  const line = Array.from({ length: lap }, (_, i) => {
    const p = spline.getPointAt(i / lap).multiplyScalar(scale);
    if (lift) p.y /= scale; // 설계한 높이(교차로 간격)를 그대로 유지
    return p;
  });
  const index = (i: number) => ((i % lap) + lap) % lap;
  for (const [start, span] of layout.forks) {
    const end = start + span;
    // Keep both road surfaces coplanar wherever their widths overlap.
    // Ease the grade into this section to avoid a step under the wheels.
    const level = (line[start].y + line[end].y) / 2;
    for (let i = start - 85; i <= end + 85; i++) {
      const blend = Math.max(0, start - i, i - end) / 85;
      line[i].y = level + (line[i].y - level) * blend * blend * (3 - 2 * blend);
    }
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
  const cuts = layout.forks.map(([start, span], id) => {
    const end = start + span;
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

    const mid = Math.floor(span / 2);
    const side = Math.sign(
      path[mid]
        .clone()
        .sub(line[start + mid])
        .dot(new Vector3(tangent[start + mid].z, 0, -tangent[start + mid].x)),
    );
    return { id, start, end, span, length, width, away, ratio: span / length, path, direction, side };
  });
  function frame(d: number, x = 0, y = 0, shortcut = false) {
    const u = index(d);
    const cut = shortcut ? cuts.find((c) => u >= c.start && u < c.end) : undefined;
    const points = cut ? cut.path : line,
      dirs = cut ? cut.direction : tangent;
    const pos = cut ? u - cut.start : u,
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
    cuts,
    layout,
  };
}
