import * as T from 'three';
import { blush, clay, gold, ink, sculpt, skin, snow, type Sculpt } from './sculpt';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// 0 기본 · 1 드리프트 · 2 부스터 · 3 피격 · 4 우승
export type Mood = 0 | 1 | 2 | 3 | 4;

interface Look {
  hair: string;
  shade: string; // 머리 그림자·브릿지
  eye: string;
  top: string; // 상의
  sleeve: string;
  hand: string; // 장갑·손
}
// 순서는 CHARACTERS 와 같다: 야뿌, 하루노츠키, 만조, 모야, 윤타미, 야무지, 난워니, 꾸티뉴, 김옥독, 다뮤_, 봄세이
export const looks: Look[] = [
  { hair: '#7c86f0', shade: '#5560c9', eye: '#3f7bff', top: '#f6f4ff', sleeve: '#f6f4ff', hand: snow },
  { hair: '#fbe9cf', shade: '#e9cfa9', eye: '#4d8dff', top: '#fde4ea', sleeve: '#fff4ef', hand: skin },
  { hair: '#2a2446', shade: '#18142c', eye: '#2c9cff', top: '#fbfbff', sleeve: '#fbfbff', hand: skin },
  { hair: '#ffd36b', shade: '#f0b23f', eye: '#43c46a', top: '#e8343c', sleeve: '#e8343c', hand: snow },
  { hair: '#1d1a24', shade: '#e0203a', eye: '#ff2f45', top: '#1c1a24', sleeve: '#1c1a24', hand: '#1c1a24' },
  { hair: '#4a1e22', shade: '#33121a', eye: '#e8283c', top: '#f4e7d6', sleeve: '#f4e7d6', hand: skin },
  { hair: '#1c1822', shade: '#0d0b12', eye: '#ffc21a', top: '#1d1b22', sleeve: '#1d1b22', hand: skin },
  { hair: '#1e1a22', shade: '#0f0d12', eye: '#e1a234', top: '#18171d', sleeve: '#18171d', hand: '#18171d' },
  { hair: '#8fdcf2', shade: '#5fb7d6', eye: '#21c7b4', top: '#1d1f2a', sleeve: '#1d1f2a', hand: skin },
  { hair: '#1b2260', shade: '#2f6dff', eye: '#3b78ff', top: '#17161f', sleeve: '#17161f', hand: '#17161f' },
  { hair: '#1f1b26', shade: '#0f0c14', eye: '#3a83ff', top: '#ffd84a', sleeve: '#ffd84a', hand: skin },
];

// 얼굴 앞면 위의 점: 머리 중심 기준 x, y 에서 피부 표면 z
const face = (x: number, y: number) => 0.02 + 0.565 * Math.sqrt(Math.max(0, 1 - (x / 0.6) ** 2 - ((y + 0.02) / 0.57) ** 2));

function eyes(s: Sculpt, id: number, mood: Mood) {
  const { orb, panel, ring } = s;
  const L = looks[id];
  const male = id === 7;
  for (const side of [-1, 1]) {
    const x = side * 0.215,
      y = -0.09,
      z = face(x, y);
    if (mood === 4 || (mood === 2 && id === 0)) {
      // ^^ 눈
      ring(ink, x, y - 0.06, z + 0.005, 0.09, 0.03, 0, -0.2, side * 0.35, Math.PI);
      continue;
    }
    if (mood === 3) {
      // 소용돌이 눈
      ring(ink, x, y, z + 0.004, 0.085, 0.017, 0, -0.18, side * 0.33);
      ring(ink, x, y, z + 0.01, 0.042, 0.015, 0, -0.18, side * 0.33);
      continue;
    }
    const squint = mood === 1 ? 0.55 : 1;
    const h = (male ? 0.13 : 0.165) * squint,
      w = male ? 0.115 : 0.125;
    orb(snow, x, y, z - 0.012, w, h, 0.045, 0, 0, side * 0.3);
    orb(L.eye, x, y - 0.012 * squint, z + 0.004, w * 0.84, h * 0.86, 0.04, 0, 0, side * 0.3);
    orb(ink, x, y - 0.006, z + 0.016, w * 0.42, h * 0.5, 0.03, 0, 0, side * 0.3);
    orb(new T.Color(L.eye).lerp(new T.Color('#ffffff'), 0.45).getStyle(), x, y - h * 0.5, z + 0.018, w * 0.5, h * 0.22, 0.02, 0, 0, side * 0.3);
    orb(snow, x - side * 0.03, y + h * 0.36, z + 0.03, 0.036, 0.046 * squint, 0.016);
    orb(snow, x + side * 0.035, y - h * 0.28, z + 0.028, 0.017, 0.02, 0.012);
    if (mood === 2) {
      // 반짝이는 별 하이라이트
      panel(snow, x + side * 0.02, y + 0.02, z + 0.036, 0.11, 0.016, 0.012, 0.785);
      panel(snow, x + side * 0.02, y + 0.02, z + 0.036, 0.11, 0.016, 0.012, -0.785);
    }
    // 윗속눈썹
    panel(ink, x + side * 0.01, y + h * 0.92, z + 0.012, w * 2.05, 0.034, 0.03, side * -0.14, 0, side * 0.3);
    if (!male) panel(ink, x + side * 0.118, y + h * 0.78, z - 0.01, 0.05, 0.024, 0.024, side * -0.6, 0, side * 0.5);
    if (mood === 1) {
      // 집중한 눈썹
      panel(L.shade, x, y + 0.2, z, 0.13, 0.03, 0.03, side * 0.38, 0, side * 0.3);
    }
  }
  // 볼 터치
  for (const side of [-1, 1]) orb(blush, side * 0.335, -0.235, face(side * 0.335, -0.235) - 0.01, mood === 4 ? 0.1 : 0.082, 0.042, 0.03);
}

function mouth(s: Sculpt, mood: Mood, id: number) {
  const { orb, panel, ring } = s;
  const y = -0.3,
    z = face(0, y);
  if (mood === 0) {
    ring('#7a2338', 0, y + 0.03, z + 0.002, 0.05, 0.013, Math.PI, -0.35, 0, Math.PI);
  } else if (mood === 1) {
    // 이를 악문 입
    panel(ink, 0, y, z - 0.005, 0.15, 0.06, 0.03, 0, -0.35);
    panel(snow, 0, y, z + 0.005, 0.125, 0.038, 0.02, 0, -0.35);
  } else if (mood === 2 || mood === 4) {
    const big = mood === 4 ? 1.25 : 1;
    orb('#7c1d34', 0, y - 0.01, z - 0.012, 0.085 * big, 0.072 * big, 0.03, 0, -0.35);
    orb('#ff7d93', 0, y - 0.04 * big, z - 0.002, 0.05 * big, 0.028 * big, 0.022, 0, -0.35);
    if (id === 6 || id === 4) panel(snow, 0.045, y + 0.035 * big, z + 0.004, 0.025, 0.028, 0.012); // 송곳니
  } else {
    // 물결 입과 땀방울
    for (let i = -1; i <= 1; i++) panel(ink, i * 0.036, y + (i % 2 ? 0.008 : -0.008), z + 0.002, 0.042, 0.014, 0.014, i % 2 ? 0.6 : -0.6);
    orb('#8fd8ff', 0.46, 0.12, face(0.46, 0.12) + 0.02, 0.04, 0.06, 0.03);
  }
}

// 앞머리 한 가닥: 이마 위에서 아래로 늘어진 타원
function bang(s: Sculpt, c: string, x: number, len = 0.3, tilt = 0, width = 0.13) {
  const y = 0.33 - len * 0.32;
  s.orb(c, x, y, face(x, 0.12) + 0.035 - Math.abs(x) * 0.12, width, len, 0.1, tilt, -0.25);
}

// 기본 머리 덮개 + 앞머리
function scalp(s: Sculpt, c: string, opts: { fringe?: 'full' | 'side' | 'short' | 'part'; volume?: number } = {}) {
  const v = opts.volume ?? 1;
  s.orb(c, 0, 0.11, -0.06, 0.665 * v, 0.66 * v, 0.64 * v);
  const style = opts.fringe ?? 'full';
  if (style === 'full') {
    for (let i = -3; i <= 3; i++) bang(s, c, i * 0.125, 0.34 - Math.abs(i) * 0.03, i * 0.1 + (i % 2 ? 0.08 : -0.05));
  } else if (style === 'side') {
    for (let i = -3; i <= 3; i++) bang(s, c, i * 0.125, i < 0 ? 0.36 : 0.3 - i * 0.03, 0.32);
  } else if (style === 'part') {
    for (const side of [-1, 1]) for (let i = 1; i <= 3; i++) bang(s, c, side * (i * 0.125 - 0.05), 0.33 - i * 0.02, side * (0.28 + i * 0.05));
  } else {
    for (let i = -3; i <= 3; i++) bang(s, c, i * 0.125, 0.24, i * 0.13);
  }
}
// 옆머리(얼굴 옆으로 내려오는 가닥)
function locks(s: Sculpt, c: string, len = 0.42, out = 0.5) {
  for (const side of [-1, 1]) {
    s.orb(c, side * out, -0.12 - len * 0.35, 0.22, 0.12, len, 0.15, side * 0.12);
    s.orb(c, side * (out + 0.06), -0.08, 0.02, 0.15, len * 0.8, 0.22, side * 0.08);
  }
}
// 등 뒤 긴 머리 (웨이브)
function mane(s: Sculpt, c: string, d: string, len: number, wide = 0.62, wave = true) {
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * wide * 0.3;
    const drop = len * (1 - Math.abs(i - 2) * 0.08);
    s.orb(i % 2 ? d : c, x, 0.05 - drop * 0.45, -0.32 - Math.abs(i - 2) * 0.03, 0.2, drop * 0.55, 0.22, (i - 2) * 0.12);
    if (wave) s.orb(c, x + (i % 2 ? 0.04 : -0.04), -drop * 0.88, -0.32, 0.16, 0.16, 0.17);
  }
}
function bow(s: Sculpt, c: string, knot: string, x: number, y: number, z: number, size: number, ry = 0, rz = 0) {
  const { orb } = s;
  for (const side of [-1, 1]) {
    const dx = Math.cos(ry) * side * size * 0.95,
      dz = -Math.sin(ry) * side * size * 0.95;
    orb(c, x + dx, y + side * size * Math.sin(rz) * 0.4, z + dz, size, size * 0.62, size * 0.45, side * 0.35 + rz, 0, ry);
    orb(c, x + dx * 0.6, y - size * 0.7, z + dz * 0.6, size * 0.3, size * 0.6, size * 0.2, side * 0.4, 0, ry);
  }
  orb(knot, x, y, z, size * 0.38, size * 0.42, size * 0.38);
}
function catEar(s: Sculpt, c: string, inner: string, side: number, y = 0.62, out = 0.4) {
  s.spike(c, side * out, y, -0.04, 0.17, 0.34, -side * 0.42);
  s.spike(inner, side * out * 0.98, y - 0.02, 0.04, 0.09, 0.22, -side * 0.42);
}

function hair(s: Sculpt, id: number) {
  const { orb, panel, ring, tube, spike } = s;
  const { hair: c, shade: d } = looks[id];
  switch (id) {
    case 0: {
      // 야뿌: 푸른 보라 웨이브 장발, 닻 장식 남색 베레모
      scalp(s, c, { fringe: 'part' });
      locks(s, c, 0.62);
      mane(s, c, d, 1.15, 0.7);
      orb('#232a5c', 0.08, 0.56, -0.04, 0.72, 0.2, 0.66, -0.22);
      orb('#2f3878', 0.08, 0.6, -0.04, 0.5, 0.12, 0.46, -0.22);
      orb('#232a5c', 0.2, 0.76, -0.02, 0.07, 0.07, 0.07);
      panel(gold, 0.55, 0.44, 0.22, 0.045, 0.13, 0.03, -0.2);
      panel(gold, 0.55, 0.39, 0.22, 0.12, 0.03, 0.03, -0.2);
      ring(gold, 0.55, 0.36, 0.22, 0.045, 0.012, Math.PI, 0, 0, Math.PI);
      break;
    }
    case 1: {
      // 하루노츠키: 크림 웨이브 장발, 고양이 귀 후드, 초승달
      const hood = '#f1dcc6';
      orb(hood, 0, 0.12, -0.1, 0.76, 0.74, 0.72);
      scalp(s, c, { fringe: 'full' });
      locks(s, c, 0.7, 0.53);
      mane(s, c, d, 1.0, 0.8);
      for (const side of [-1, 1]) {
        catEar(s, hood, '#ffc0c8', side, 0.72, 0.44);
        orb('#ff9fb4', side * 0.42, -0.62, 0.3, 0.07, 0.05, 0.05);
      }
      ring(gold, -0.5, 0.45, 0.28, 0.1, 0.028, 0.4, 0, -0.6, Math.PI * 1.2);
      for (const side of [-1, 1]) orb('#3a2f2a', side * 0.13, 0.62, 0.48, 0.045, 0.05, 0.02); // 후드 얼굴 무늬
      break;
    }
    case 2: {
      // 만조: 남색 단발, 주황 줄무늬 야구모자(챙 뒤로)
      scalp(s, c, { fringe: 'short' });
      locks(s, c, 0.4, 0.52);
      for (let i = -2; i <= 2; i++) orb(c, i * 0.2, -0.32, -0.3, 0.16, 0.26, 0.16, i * 0.2);
      orb('#232a63', 0, 0.36, -0.04, 0.69, 0.42, 0.68);
      orb(snow, 0, 0.5, 0.33, 0.36, 0.26, 0.3);
      panel('#ff8a2a', 0, 0.62, 0.02, 0.09, 0.05, 0.8, 0, -0.2);
      panel('#232a63', 0, 0.38, -0.78, 0.6, 0.05, 0.42, 0, -0.12);
      orb('#232a63', 0, 0.78, -0.04, 0.07, 0.05, 0.07);
      for (const side of [-1, 1]) panel(ink, side * 0.05, 0.5, 0.6, 0.05, 0.05, 0.02, side * 0.785); // X 마크
      break;
    }
    case 3: {
      // 모야: 금발 똥머리, 산타 모자
      scalp(s, c, { fringe: 'side' });
      locks(s, c, 0.55, 0.53);
      orb(c, -0.42, -0.25, -0.42, 0.3, 0.3, 0.3);
      orb('#fff3dd', 0.18, 0.3, 0.52, 0.06, 0.16, 0.04, -0.3); // 흰 브릿지
      orb('#e3262f', 0, 0.48, -0.06, 0.68, 0.36, 0.66);
      ring(snow, 0, 0.36, -0.04, 0.6, 0.1, 0, Math.PI / 2 - 0.08);
      spike('#e3262f', 0.32, 0.86, -0.2, 0.32, 0.72, -1.1);
      orb(snow, 0.7, 0.72, -0.28, 0.15, 0.15, 0.15);
      break;
    }
    case 4: {
      // 윤타미: 검은 장발에 빨간 브릿지, 빨간 리본, 헤드폰
      scalp(s, c, { fringe: 'full' });
      locks(s, c, 0.6, 0.52);
      mane(s, c, c, 0.95, 0.66, false);
      orb(d, -0.36, 0.05, 0.42, 0.07, 0.42, 0.08, -0.25);
      orb(d, -0.5, -0.4, 0.2, 0.08, 0.4, 0.1, -0.1);
      bow(s, '#e3203a', '#a6122a', 0.5, 0.42, -0.28, 0.2, -1.1, 0.2);
      ring('#232029', 0, 0.12, -0.04, 0.68, 0.055, 0, 0, Math.PI / 2, Math.PI);
      for (const side of [-1, 1]) {
        tube('#232029', side * 0.66, -0.06, 0, 0.2, 0.14, Math.PI / 2);
        tube('#e3203a', side * 0.74, -0.06, 0, 0.13, 0.03, Math.PI / 2);
      }
      orb(snow, 0.75, -0.04, 0.02, 0.04, 0.05, 0.05);
      break;
    }
    case 5: {
      // 야무지: 짙은 갈색 웨이브 장발, 큰 갈색 리본, 초승달 핀
      scalp(s, c, { fringe: 'full', volume: 1.04 });
      locks(s, c, 0.75, 0.56);
      mane(s, c, d, 1.2, 0.95);
      bow(s, '#5a1f1d', '#3c1110', 0, 0.62, -0.38, 0.33);
      ring(gold, 0.42, 0.38, 0.4, 0.075, 0.024, 0.7, 0, -0.5, Math.PI * 1.2);
      for (const side of [-1, 1]) orb(gold, side * 0.6, -0.22, 0.08, 0.035, 0.035, 0.035);
      break;
    }
    case 6: {
      // 난워니: 검은 양갈래 똥머리, 노란 리본, 번개 핀
      scalp(s, c, { fringe: 'full' });
      locks(s, c, 0.45, 0.52);
      for (const side of [-1, 1]) {
        orb(c, side * 0.47, 0.5, -0.16, 0.26, 0.26, 0.26);
        orb(d, side * 0.47, 0.5, -0.16, 0.18, 0.28, 0.18);
        orb(c, side * 0.52, -0.42, -0.2, 0.14, 0.3, 0.14);
      }
      bow(s, '#ffd21a', '#e8a900', 0.12, 0.7, 0.0, 0.26, 0, -0.15);
      panel('#ffd21a', -0.38, 0.32, 0.45, 0.05, 0.14, 0.02, 0.5);
      panel('#ffd21a', -0.35, 0.22, 0.47, 0.05, 0.14, 0.02, -0.5);
      orb(snow, 0.3, 0.38, 0.47, 0.07, 0.06, 0.03); // 고양이 핀
      break;
    }
    case 7: {
      // 꾸티뉴: 검은 단발, 흰 중절모
      scalp(s, c, { fringe: 'short', volume: 0.98 });
      for (const side of [-1, 1]) orb(c, side * 0.55, -0.12, 0.02, 0.12, 0.3, 0.22);
      tube('#f2f0ea', 0, 0.42, -0.04, 0.95, 0.04, 0, -0.08, 0, 24);
      tube('#f7f5f0', 0, 0.62, -0.06, 0.5, 0.4, 0, -0.08, 0, 20, 0.44);
      tube('#18171d', 0, 0.5, -0.05, 0.52, 0.1, 0, -0.08, 0, 20);
      orb('#e7e4dc', 0, 0.83, -0.08, 0.36, 0.06, 0.32);
      break;
    }
    case 8: {
      // 김옥독: 하늘색 장발 포니테일, 검은 머리띠
      scalp(s, c, { fringe: 'side' });
      locks(s, c, 0.6, 0.53);
      orb(c, 0, 0.42, -0.6, 0.24, 0.24, 0.24);
      orb(c, 0, -0.1, -0.78, 0.26, 0.62, 0.24, 0, -0.35);
      orb(d, 0.05, -0.55, -0.86, 0.2, 0.42, 0.18, 0.1, -0.2);
      orb(c, -0.06, -0.92, -0.84, 0.15, 0.24, 0.14, -0.2);
      ring('#15141c', 0, 0.12, 0.0, 0.67, 0.05, 0, -0.35, Math.PI / 2, Math.PI);
      panel('#c8d3e8', 0.4, 0.4, 0.42, 0.13, 0.03, 0.02, 0.35); // 머리핀
      break;
    }
    case 9: {
      // 다뮤_: 남색 장발 + 파란 브릿지, 검은 고양이 귀
      scalp(s, c, { fringe: 'full' });
      locks(s, c, 0.68, 0.53);
      mane(s, c, d, 1.1, 0.8);
      for (const side of [-1, 1]) {
        catEar(s, '#16152a', '#2f6dff', side, 0.66, 0.42);
        orb(d, side * 0.28, 0.12, 0.47, 0.05, 0.34, 0.06, side * 0.15);
      }
      panel('#c8d3e8', -0.32, 0.34, 0.47, 0.1, 0.025, 0.02, -0.3);
      panel('#c8d3e8', -0.33, 0.3, 0.47, 0.1, 0.025, 0.02, -0.3);
      break;
    }
    default: {
      // 봄세이: 검은 웨이브 단발, 동그란 안경, 꽃핀
      scalp(s, c, { fringe: 'part', volume: 1.03 });
      locks(s, c, 0.5, 0.56);
      for (let i = -2; i <= 2; i++) orb(c, i * 0.24, -0.38, -0.25, 0.2, 0.28, 0.2, i * 0.2);
      for (const side of [-1, 1]) orb(c, side * 0.66, -0.46, 0.08, 0.14, 0.18, 0.15);
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        orb('#c79bff', 0.36 + Math.cos(a) * 0.05, 0.4 + Math.sin(a) * 0.05, 0.42, 0.04, 0.04, 0.02);
      }
      orb(gold, 0.36, 0.4, 0.44, 0.025, 0.025, 0.02);
      break;
    }
  }
}
function glasses(s: Sculpt) {
  for (const side of [-1, 1]) {
    const x = side * 0.215;
    s.ring('#2a2530', x, -0.09, face(x, -0.09) + 0.05, 0.135, 0.016, 0, 0, side * 0.28);
    s.panel('#2a2530', side * 0.44, -0.05, face(side * 0.44, -0.05) - 0.03, 0.12, 0.02, 0.02, 0, 0, side * 0.9);
  }
  s.ring('#2a2530', 0, -0.06, face(0, -0.06) + 0.05, 0.05, 0.014, 0, 0, 0, Math.PI);
}

// 머리: 고정 부분 하나와 표정 5종(하나만 보임)
export function buildHead(id: number) {
  const s = sculpt();
  s.orb(skin, 0, 0, 0.02, 0.6, 0.57, 0.565);
  for (const side of [-1, 1]) s.orb(skin, side * 0.58, -0.08, -0.02, 0.08, 0.12, 0.08);
  hair(s, id);
  if (id === 10) glasses(s);
  const parts = [s.bake().geometry];
  for (const mood of [0, 1, 2, 3, 4] as Mood[]) {
    const f = sculpt();
    eyes(f, id, mood);
    mouth(f, mood, id);
    parts.push(f.bake().geometry);
  }
  // 정점은 한 버퍼에 두고 표정마다 (머리 + 표정 k) 인덱스만 바꿔 그리기 호출을 하나로 줄인다.
  const geo = mergeGeometries(parts);
  const counts = parts.map((g) => g.attributes.position.count);
  parts.forEach((g) => g.dispose());
  const total = geo.attributes.position.count;
  const Index = total > 65535 ? Uint32Array : Uint16Array;
  let start = counts[0];
  const faces = counts.slice(1).map((n) => {
    const idx = new Index(counts[0] + n);
    for (let i = 0; i < counts[0]; i++) idx[i] = i;
    for (let i = 0; i < n; i++) idx[counts[0] + i] = start + i;
    start += n;
    return new T.BufferAttribute(idx, 1);
  });
  geo.setIndex(faces[0]);
  const head = new T.Mesh(geo, clay());
  return { head, faces };
}

// 상반신 의상 (카트 좌표계, 정면 +z)
function outfit(s: Sculpt, id: number) {
  const { orb, panel, ring } = s;
  const L = looks[id];
  orb(L.top, 0, 1.3, -0.3, 0.47, 0.5, 0.38);
  orb(skin, 0, 1.72, -0.27, 0.14, 0.12, 0.13);
  const front = 0.06;
  switch (id) {
    case 0:
      // 세일러 칼라 + 흰 리본
      panel('#232a5c', 0, 1.62, -0.52, 0.66, 0.05, 0.36, 0, 0.5);
      for (const side of [-1, 1]) {
        panel('#232a5c', side * 0.2, 1.5, front, 0.2, 0.05, 0.36, side * 0.6, 1.1);
        orb(snow, side * 0.11, 1.48, front + 0.02, 0.13, 0.08, 0.06, side * 0.4);
      }
      orb('#cdd4ff', 0, 1.47, front + 0.04, 0.05, 0.05, 0.04);
      break;
    case 1:
      for (const side of [-1, 1]) orb('#ffb3c6', side * 0.12, 1.55, front, 0.11, 0.07, 0.05, side * 0.4);
      orb(gold, 0, 1.6, front, 0.04, 0.04, 0.04);
      ring('#f3d6c7', 0, 1.64, -0.27, 0.22, 0.05, 0, Math.PI / 2);
      break;
    case 2:
      orb(snow, 0, 1.62, -0.6, 0.38, 0.22, 0.2);
      for (const side of [-1, 1]) panel('#232a63', side * 0.07, 1.42, front + 0.02, 0.02, 0.2, 0.02);
      panel('#232a63', 0, 1.22, front + 0.03, 0.3, 0.08, 0.02);
      break;
    case 3:
      panel(snow, 0, 1.3, front, 0.12, 0.52, 0.05);
      ring(snow, 0, 1.66, -0.28, 0.22, 0.08, 0, Math.PI / 2);
      for (const y of [1.18, 1.36]) orb(gold, 0.1, y, front + 0.03, 0.035, 0.035, 0.03);
      break;
    case 4:
      panel(snow, 0, 1.45, front, 0.18, 0.3, 0.04);
      panel('#e3203a', 0, 1.52, front + 0.03, 0.08, 0.12, 0.03);
      for (const side of [-1, 1]) panel('#e3203a', side * 0.36, 1.25, -0.1, 0.03, 0.4, 0.06);
      break;
    case 5:
      panel('#5a1f1d', 0, 1.2, front, 0.4, 0.3, 0.05);
      for (const side of [-1, 1]) orb('#5a1f1d', side * 0.1, 1.55, front + 0.02, 0.12, 0.08, 0.05, side * 0.4);
      orb('#d8203a', 0, 1.55, front + 0.05, 0.045, 0.045, 0.04);
      ring(snow, 0, 1.66, -0.28, 0.21, 0.05, 0, Math.PI / 2);
      break;
    case 6:
      panel('#ffd21a', 0, 1.3, front + 0.01, 0.035, 0.52, 0.03);
      for (const side of [-1, 1]) orb('#ffd21a', side * 0.1, 1.56, front + 0.02, 0.1, 0.07, 0.05, side * 0.4);
      orb('#1d1b22', 0, 1.64, -0.58, 0.36, 0.2, 0.2);
      break;
    case 7:
      panel(snow, 0, 1.47, front, 0.18, 0.28, 0.03, 0, 0, 0);
      panel('#f4f4f4', 0, 1.38, front + 0.03, 0.06, 0.32, 0.02);
      for (const side of [-1, 1]) panel('#2a2832', side * 0.15, 1.45, front + 0.01, 0.1, 0.32, 0.03, side * 0.35);
      break;
    case 8:
      panel(snow, 0, 1.38, front, 0.22, 0.4, 0.04);
      panel('#c8d3e8', 0, 1.4, front + 0.03, 0.04, 0.34, 0.02);
      break;
    case 9:
      panel('#26243a', 0, 1.38, front, 0.22, 0.36, 0.04);
      ring('#2f6dff', 0, 1.7, -0.27, 0.15, 0.025, 0, Math.PI / 2);
      orb('#c8d3e8', 0, 1.52, front + 0.03, 0.04, 0.04, 0.03);
      break;
    default:
      // 청멜빵 + 26
      panel('#3d6fb5', 0, 1.2, front, 0.42, 0.34, 0.05);
      for (const side of [-1, 1]) panel('#3d6fb5', side * 0.16, 1.5, -0.1, 0.07, 0.3, 0.36, 0, 0.3);
      panel(snow, -0.05, 1.22, front + 0.03, 0.06, 0.12, 0.01);
      panel(snow, 0.05, 1.22, front + 0.03, 0.06, 0.12, 0.01);
      for (const side of [-1, 1]) orb('#e4e7f2', side * 0.15, 1.36, front + 0.03, 0.03, 0.03, 0.02);
      break;
  }
}

const UP = new T.Vector3(0, 1, 0);
// 드라이버: 상체·머리·팔·핸들. 기울기와 표정은 animate 에서 갱신.
export function buildDriver(id: number) {
  const L = looks[id];
  const rider = new T.Group();
  const body = sculpt();
  outfit(body, id);
  rider.add(body.bake());
  const { head, faces } = buildHead(id);
  head.position.set(0, 2.3, -0.24);
  rider.add(head);
  const wheel = new T.Group();
  const w = sculpt();
  w.ring('#24222e', 0, 0, 0, 0.27, 0.045);
  w.panel('#24222e', 0, 0, 0, 0.5, 0.05, 0.04);
  w.orb(L.hand === skin ? '#3a3648' : '#5a5870', 0, 0, 0.02, 0.08, 0.08, 0.05);
  for (const side of [-1, 1]) w.orb(L.hand, side * 0.26, 0.04, 0.03, 0.105, 0.105, 0.105);
  wheel.add(w.bake());
  wheel.position.set(0, 1.4, 0.42);
  wheel.rotation.x = -0.95;
  rider.add(wheel);
  // 양팔은 한 메시에 담고 매 프레임 정점만 옮긴다(팔 하나 120정점).
  const a = sculpt();
  a.tube(L.sleeve, 0, 0, 0, 0.09, 1, 0, 0, 0, 10, 0.11);
  const armGeo = a.bake().geometry;
  const arm = armGeo.attributes.position.array as Float32Array,
    armNormal = armGeo.attributes.normal.array as Float32Array;
  const both = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(arm.length * 2), 3).setUsage(T.DynamicDrawUsage);
  const nor = new T.BufferAttribute(new Float32Array(arm.length * 2), 3).setUsage(T.DynamicDrawUsage);
  const tint = new Float32Array(arm.length * 2);
  tint.set(armGeo.attributes.color.array as Float32Array);
  tint.set(armGeo.attributes.color.array as Float32Array, arm.length);
  both.setAttribute('position', pos).setAttribute('normal', nor).setAttribute('color', new T.BufferAttribute(tint, 3));
  both.boundingSphere = new T.Sphere(new T.Vector3(0, 1.8, 0), 1.6);
  armGeo.dispose();
  const arms = new T.Mesh(both, clay());
  rider.add(arms);
  const hands = [-1, 1].map((side) => new T.Vector3(side * 0.26, 0.04, 0.03));
  const shoulder = [-1, 1].map((side) => new T.Vector3(side * 0.4, 1.53, -0.26));
  const raised = [-1, 1].map((side) => new T.Vector3(side * 0.5, 2.55, -0.05));
  const at = new T.Vector3(),
    dir = new T.Vector3(),
    mid = new T.Vector3(),
    turn = new T.Quaternion(),
    stretch = new T.Vector3(),
    m = new T.Matrix4(),
    n = new T.Matrix3();
  function reach(i: number, target: T.Vector3) {
    dir.subVectors(target, shoulder[i]);
    const len = dir.length();
    mid.copy(shoulder[i]).addScaledVector(dir, 0.5);
    turn.setFromUnitVectors(UP, dir.divideScalar(len));
    m.compose(mid, turn, stretch.set(1, len, 1));
    n.getNormalMatrix(m);
    const e = m.elements,
      q = n.elements,
      out = pos.array as Float32Array,
      outN = nor.array as Float32Array,
      off = i * arm.length;
    for (let k = 0; k < arm.length; k += 3) {
      const x = arm[k],
        y = arm[k + 1],
        z = arm[k + 2];
      out[off + k] = e[0] * x + e[4] * y + e[8] * z + e[12];
      out[off + k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      out[off + k + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const u = armNormal[k],
        v = armNormal[k + 1],
        w = armNormal[k + 2];
      const nx = q[0] * u + q[3] * v + q[6] * w,
        ny = q[1] * u + q[4] * v + q[7] * w,
        nz = q[2] * u + q[5] * v + q[8] * w;
      const l = Math.hypot(nx, ny, nz) || 1;
      outN[off + k] = nx / l;
      outN[off + k + 1] = ny / l;
      outN[off + k + 2] = nz / l;
    }
    pos.needsUpdate = true;
    nor.needsUpdate = true;
  }
  let shown = 0,
    held = -1,
    gripped = 0;
  function pose(mood: Mood, steer: number, lean: number, time: number) {
    if (shown !== mood) {
      head.geometry.setIndex(faces[mood]);
      shown = mood;
    }
    rider.rotation.z = lean;
    rider.rotation.x = mood === 2 ? -0.1 : 0;
    rider.position.y = mood === 4 ? Math.abs(Math.sin(time * 6)) * 0.25 : 0;
    head.rotation.set(
      mood === 4 ? -0.12 : Math.sin(time * 17) * 0.02,
      mood === 3 ? Math.sin(time * 22) * 0.35 : lean * 1.4,
      mood === 3 ? Math.sin(time * 15) * 0.12 : -lean * 0.8,
    );
    wheel.visible = mood !== 4;
    if (mood === 4) {
      for (let i = 0; i < 2; i++) reach(i, at.copy(raised[i]).setY(2.55 + Math.sin(time * 6 + i) * 0.08));
      held = -1;
      return;
    }
    // 조향이 거의 그대로면 팔 정점 갱신을 건너뛴다.
    if (held === mood && Math.abs(steer - gripped) < 0.012) return;
    held = mood;
    gripped = steer;
    wheel.rotation.z = -steer;
    wheel.updateMatrix();
    for (let i = 0; i < 2; i++) reach(i, at.copy(hands[i]).applyMatrix4(wheel.matrix));
  }
  return { rider, head, pose };
}
