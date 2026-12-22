import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { chrome, clay, gold, ink, sculpt, snow, type Sculpt } from './sculpt';

// 카트 좌표계: 정면 +z, 바퀴 중심 (±1.008, 0.481, -1.03 / 1.07), 반지름 0.466.
// 모든 카트는 같은 바퀴 위치·지름과 폭 2.3 × 길이 3.7 외곽을 쓰고 장식만 다르다(성능 동일).

export const kartNames = [
  '뿌카 콜라 로켓',
  '초승달 마차',
  '서핑보드 카트',
  '선물 썰매',
  '게이밍 리그',
  '고딕 체스 마차',
  '썬더 볼트',
  '클래식 로드스터',
  '지휘 장갑차',
  '네온 캣 카트',
  '꽃밭 버기',
];
// 부스터: 불꽃 안쪽, 바깥, 입자
export const boosts: [string, string, string][] = [
  ['#ffffff', '#ff3b30', '#ffd6d0'],
  ['#fff7d6', '#a58bff', '#ffe38a'],
  ['#e6fbff', '#16b5ff', '#8ef0ff'],
  ['#fff3c2', '#ff8a1c', '#ffffff'],
  ['#ffe1e6', '#ff2a4a', '#7dff9c'],
  ['#f6e6ff', '#9b4dff', '#ff7bdc'],
  ['#fffbd1', '#ffc400', '#fff36b'],
  ['#eafff2', '#21d36a', '#c8ffdf'],
  ['#e8fbff', '#55c9ff', '#d5e6f5'],
  ['#ffe3f2', '#ff4fb0', '#6f9bff'],
  ['#fffde0', '#8fdc4f', '#ffe066'],
];

const X = Math.PI / 2;

function chassis(s: Sculpt, color: string) {
  const { panel, tube } = s;
  panel(ink, 0, 0.42, 0, 1.72, 0.24, 3.3);
  panel('#2b2838', 0, 1.12, -0.74, 0.86, 0.78, 0.18, 0, -0.12);
  panel(color, 0, 1.5, -0.78, 0.9, 0.08, 0.22, 0, -0.12);
  tube(ink, 0, 1.08, 0.2, 0.045, 0.7, 0, -0.95);
  for (const side of [-1, 1]) {
    // 배기구 받침(부스터 불꽃 위치는 모든 카트가 같음)
    tube('#3d4150', side * 0.56, 0.49, -1.62, 0.2, 0.34, 0, X);
  }
}

// 바퀴: 타이어·림 공통, 허브 장식만 멤버별
function hub(w: Sculpt, id: number, side: number, rim: string, color: string) {
  const { orb, panel, ring, spike } = w;
  const x = side * 0.236;
  switch (id) {
    case 0: // 병뚜껑
      w.tube(rim, x, 0, 0, 0.27, 0.05, X, 0, 0, 16);
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        panel(chrome, x, Math.sin(a) * 0.29, Math.cos(a) * 0.29, 0.05, 0.05, 0.05);
      }
      return;
    case 1: // 별
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        spike(gold, x, Math.sin(a) * 0.11, Math.cos(a) * 0.11, 0.06, 0.2, 0, -a - X);
      }
      orb(gold, x, 0, 0, 0.07, 0.07, 0.07);
      return;
    case 7: // 화이트월
      ring(snow, side * 0.22, 0, 0, 0.36, 0.05, 0, 0, X);
      w.tube(chrome, x, 0, 0, 0.2, 0.05, X, 0, 0, 16);
      orb(chrome, x + side * 0.03, 0, 0, 0.08, 0.08, 0.08);
      return;
    case 9: // 발바닥
      orb('#ff9ccd', x, -0.04, 0, 0.03, 0.12, 0.13);
      for (let i = -1; i <= 1; i++) orb('#ff9ccd', x, 0.12 - Math.abs(i) * 0.03, i * 0.1, 0.03, 0.05, 0.05);
      return;
    case 10: // 꽃
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        orb('#ffd6ea', x, Math.sin(a) * 0.12, Math.cos(a) * 0.12, 0.03, 0.08, 0.08);
      }
      orb(gold, x, 0, 0, 0.04, 0.07, 0.07);
      return;
    default:
      for (let i = 0; i < (id === 8 ? 6 : 3); i++)
        panel(id === 8 ? '#9aa3b5' : '#ced3eb', x, 0, 0, 0.06, 0.56, 0.075, 0, (Math.PI * i) / (id === 8 ? 6 : 3));
      orb(color, x + side * 0.03, 0, 0, 0.07, 0.11, 0.11);
  }
}
export function buildWheels(id: number, color: string, accent: string) {
  const wheels: T.Mesh[] = [];
  const rear: T.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const w = sculpt();
    w.tube('#12141f', 0, 0, 0, 0.466, 0.433, X, 0, 0, 20);
    w.ring(id === 7 ? chrome : accent, 0.224 * side, 0, 0, 0.312, 0.044, 0, 0, X);
    hub(w, id, side, accent, color);
    const front = w.bake();
    front.position.set(side * 1.008, 0.481, 1.07);
    wheels.push(front);
    rear.push(front.geometry.clone().translate(side * 1.008, 0, 0));
  }
  // 뒷바퀴 둘은 같은 축으로 돌기 때문에 하나의 메시로 합친다(앞바퀴는 조향 때문에 따로).
  const axle = new T.Mesh(mergeGeometries(rear), clay());
  rear.forEach((g) => g.dispose());
  axle.position.set(0, 0.481, -1.03);
  wheels.push(axle);
  return wheels;
}

function fenders(s: Sculpt, color: string, h = 0.18) {
  for (const side of [-1, 1])
    for (const z of [-1.03, 1.07]) s.ring(color, side * 1.0, 0.5, z, 0.55, h, 0, 0, X, Math.PI);
}
function headlights(s: Sculpt, y: number, z: number, x = 0.55, c = '#e3ffff') {
  for (const side of [-1, 1]) {
    s.orb(ink, side * x, y, z - 0.02, 0.17, 0.13, 0.08);
    s.orb(c, side * x, y, z, 0.13, 0.1, 0.07);
  }
}
function wing(s: Sculpt, c: string, trim: string, y = 1.42, z = -1.45, w = 2.3) {
  s.panel(c, 0, y, z, w, 0.12, 0.5, 0, 0.12);
  s.panel(trim, 0, y + 0.07, z - 0.15, w * 0.95, 0.05, 0.14);
  for (const side of [-1, 1]) {
    s.panel(ink, side * 0.55, y - 0.28, z + 0.05, 0.08, 0.5, 0.16, side * 0.15);
    s.panel(c, side * w * 0.5, y - 0.05, z, 0.1, 0.36, 0.62, 0, 0.15);
  }
}

function body(s: Sculpt, id: number, color: string, accent: string) {
  const { orb, panel, tube, ring, spike } = s;
  switch (id) {
    case 0: {
      // 뿌카 콜라 로켓: 콜라 캔 원통 차체
      tube(color, 0, 0.8, 0.95, 0.5, 1.6, 0, X, 0, 22);
      ring(chrome, 0, 0.8, 1.75, 0.46, 0.06);
      orb('#c9ccd8', 0, 0.8, 1.76, 0.42, 0.42, 0.04);
      panel(chrome, 0, 1.0, 1.79, 0.16, 0.08, 0.02);
      ring(snow, 0, 0.8, 0.95, 0.505, 0.05, 0.4, 0, 0);
      ring(snow, 0, 0.8, 1.15, 0.505, 0.035, -0.3, 0, 0);
      ring(chrome, 0, 0.8, 0.15, 0.5, 0.05);
      panel(color, 0, 0.78, -0.45, 1.5, 0.55, 1.1);
      for (const side of [-1, 1]) {
        panel(snow, side * 0.76, 0.86, -0.45, 0.04, 0.12, 1.0);
        for (let i = 0; i < 4; i++) orb('#ffe9e6', side * (0.42 + (i % 2) * 0.08), 0.7 + i * 0.13, 0.5 + i * 0.22, 0.05, 0.05, 0.05);
      }
      tube(color, 0, 1.05, -1.3, 0.36, 0.75, 0, 0, 0, 18);
      ring(chrome, 0, 1.43, -1.3, 0.34, 0.04, 0, X);
      tube(snow, 0.18, 1.95, -1.35, 0.045, 1.1, -0.35);
      for (let i = 0; i < 4; i++) ring(color, 0.18 - 0.1 * (i - 1.5) * 0.35 + 0.05, 1.65 + i * 0.22, -1.35, 0.048, 0.02, -0.35, X);
      panel(color, 0, 1.45, -1.55, 2.1, 0.09, 0.4, 0, 0.12);
      return;
    }
    case 1: {
      // 초승달 마차: 초승달 옆판, 별 장식
      panel(color, 0, 0.76, 0, 1.45, 0.5, 2.9);
      for (const side of [-1, 1]) {
        ring(color, side * 0.82, 1.32, 0.05, 1.0, 0.17, Math.PI, 0, X, Math.PI);
        ring(gold, side * 0.88, 1.32, 0.05, 1.0, 0.05, Math.PI, 0, X, Math.PI);
        spike(gold, side * 0.88, 1.5, 1.0, 0.08, 0.3);
        spike(gold, side * 0.88, 1.5, -0.9, 0.08, 0.3);
      }
      ring(gold, 0, 1.0, 1.5, 0.22, 0.06, 0.6, 0, 0, Math.PI * 1.25);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const a = (i * Math.PI * 2) / 5;
          spike('#fff6c0', side * 0.5 + Math.sin(a) * 0.06, 0.82 + Math.cos(a) * 0.06, 1.47, 0.04, 0.14, -a);
        }
        orb('#fffbe6', side * 0.5, 0.82, 1.48, 0.06, 0.06, 0.04);
      }
      wing(s, color, gold, 1.38, -1.5, 2.0);
      for (let i = -2; i <= 2; i++) orb('#fff1a8', i * 0.4, 1.56, -1.5, 0.06, 0.06, 0.06);
      return;
    }
    case 2: {
      // 서핑보드 카트: 납작한 보드 + 지느러미
      orb(color, 0, 0.66, 0.05, 0.98, 0.16, 1.98);
      orb(snow, 0, 0.7, 0.05, 0.2, 0.15, 1.85);
      orb(accent, 0, 0.67, 0.05, 1.0, 0.1, 2.0);
      panel(color, 0, 0.9, -0.35, 1.3, 0.42, 1.2);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) ring(snow, side * 0.68, 0.95, 0.75 - i * 0.42, 0.14, 0.035, 0, 0, X, Math.PI * 1.5);
        panel('#0f4f9e', side * 0.66, 0.92, -0.35, 0.04, 0.1, 1.1);
      }
      panel(accent, 0, 1.35, -1.45, 0.07, 0.7, 0.55, 0, -0.55);
      for (const side of [-1, 1]) panel(color, side * 0.55, 1.12, -1.5, 0.06, 0.45, 0.4, side * 0.25, -0.5);
      panel(color, 0, 1.38, -1.62, 2.0, 0.08, 0.36, 0, 0.1);
      headlights(s, 0.72, 1.98, 0.32, '#c8f2ff');
      return;
    }
    case 3: {
      // 선물 썰매: 썰매 날, 털 장식, 선물 상자, 지팡이 사탕 배기구
      panel(color, 0, 0.82, -0.05, 1.55, 0.62, 2.5);
      for (const side of [-1, 1]) {
        tube(snow, side * 0.78, 1.14, -0.05, 0.09, 2.5, 0, X);
        tube(gold, side * 0.86, 0.3, 0.1, 0.05, 2.9, 0, X);
        ring(gold, side * 0.86, 0.62, 1.55, 0.32, 0.05, -X, 0, X, Math.PI * 1.3);
        orb(gold, side * 0.8, 0.86, 1.32, 0.07, 0.07, 0.07);
      }
      tube(snow, 0, 1.14, 1.2, 0.09, 1.55, X);
      panel('#2fae5a', 0, 1.22, -1.35, 0.85, 0.62, 0.62);
      panel(gold, 0, 1.22, -1.35, 0.14, 0.64, 0.64);
      panel(gold, 0, 1.22, -1.35, 0.87, 0.64, 0.14);
      for (const side of [-1, 1]) orb(gold, side * 0.15, 1.6, -1.35, 0.16, 0.1, 0.08, side * 0.4);
      for (const side of [-1, 1]) {
        tube(snow, side * 0.56, 0.8, -1.82, 0.07, 0.6, 0, 0.5);
        for (let i = 0; i < 3; i++) ring('#e3262f', side * 0.56, 0.68 + i * 0.13, -1.75 - i * 0.07, 0.072, 0.022, 0, X + 0.5);
      }
      headlights(s, 0.9, 1.25, 0.5, '#fff6cf');
      return;
    }
    case 4: {
      // 게이밍 리그: 각진 차체, RGB 띠, 키캡, 헤드셋형 흡기구
      const dark = '#1c1a24';
      panel(dark, 0, 0.78, 0.1, 1.55, 0.55, 3.1);
      panel(dark, 0, 0.98, 1.15, 1.2, 0.3, 1.1, 0, 0.25);
      const rgb = ['#ff2a4a', '#ffb02a', '#3cff7a', '#2ad4ff', '#a04bff'];
      for (const side of [-1, 1]) {
        rgb.forEach((c, i) => panel(c, side * 0.79, 0.74, 1.2 - i * 0.55, 0.03, 0.07, 0.52));
        tube(dark, side * 0.85, 1.0, -0.2, 0.26, 0.18, X);
        tube('#ff2a4a', side * 0.94, 1.0, -0.2, 0.17, 0.03, X);
      }
      const keys = ['W', 'A', 'S', 'D'];
      keys.forEach((_, i) => {
        const [x, z] = [[0, -1.12], [-0.22, -1.34], [0, -1.34], [0.22, -1.34]][i];
        panel(i ? '#2c2a36' : color, x, 1.1, z, 0.19, 0.12, 0.19);
      });
      wing(s, dark, color, 1.48, -1.55, 2.3);
      panel('#ff2a4a', 0, 1.56, -1.7, 2.1, 0.03, 0.03);
      headlights(s, 0.86, 1.68, 0.48, '#ff5a6e');
      return;
    }
    case 5: {
      // 고딕 체스 마차: 체크무늬 뒷판, 프릴 펜더, 체스 킹
      panel(color, 0, 0.8, 0.1, 1.5, 0.58, 2.8);
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 3; j++)
          panel((i + j) % 2 ? '#f4e7d6' : '#1e1726', -0.36 + i * 0.24, 1.0 + j * 0.0, -1.0 - j * 0.24, 0.24, 0.06, 0.24);
      for (const side of [-1, 1])
        for (const z of [-1.03, 1.07])
          for (let i = 0; i < 7; i++) {
            const a = (i / 6) * Math.PI;
            orb('#f4e7d6', side * 1.0, 0.52 + Math.sin(a) * 0.6, z + Math.cos(a) * 0.6, 0.12, 0.08, 0.1);
          }
      fenders(s, '#5a1f1d', 0.12);
      tube(gold, 0, 1.25, -1.45, 0.2, 0.4, 0, 0, 0, 14, 0.12);
      orb(gold, 0, 1.55, -1.45, 0.16, 0.16, 0.16);
      panel(gold, 0, 1.82, -1.45, 0.06, 0.24, 0.06);
      panel(gold, 0, 1.84, -1.45, 0.18, 0.06, 0.06);
      for (const side of [-1, 1]) panel(gold, side * 0.76, 1.1, 0.1, 0.04, 0.06, 2.7);
      headlights(s, 0.86, 1.52, 0.5, '#ffd7f0');
      return;
    }
    case 6: {
      // 썬더 볼트: 노랑·검정 경고 줄무늬, 번개 핀
      panel(color, 0, 0.78, 0.1, 1.55, 0.56, 3.0);
      spike(color, 0, 0.78, 1.78, 0.42, 0.5, -X, 0, 0);
      for (let i = 0; i < 5; i++) panel(ink, 0, 1.065, 1.0 - i * 0.28, 1.2, 0.02, 0.1, 0, 0, 0.6);
      for (const side of [-1, 1]) {
        panel(color, side * 0.95, 1.1, 0.4, 0.06, 0.5, 0.16, 0, 0.6);
        panel(color, side * 0.95, 1.25, 0.15, 0.06, 0.16, 0.5);
        panel(color, side * 0.95, 1.42, -0.1, 0.06, 0.5, 0.16, 0, 0.6);
      }
      wing(s, ink, color, 1.42, -1.5, 2.3);
      for (const side of [-1, 1]) {
        panel(color, side * 0.4, 1.62, -1.5, 0.06, 0.3, 0.1, side * 0.5);
        panel(color, side * 0.5, 1.75, -1.5, 0.06, 0.3, 0.1, -side * 0.5);
      }
      headlights(s, 0.86, 1.6, 0.5, '#fff59a');
      return;
    }
    case 7: {
      // 클래식 로드스터: 긴 보닛, 크롬 그릴, 둥근 헤드라이트, 발판, 스페어 타이어
      panel(color, 0, 0.92, 0.95, 1.05, 0.55, 1.75);
      panel(color, 0, 0.82, -0.6, 1.45, 0.6, 1.4);
      panel(chrome, 0, 0.95, 1.83, 0.8, 0.45, 0.04);
      for (let i = -3; i <= 3; i++) panel('#8d93a8', i * 0.1, 0.95, 1.85, 0.03, 0.4, 0.03);
      for (const side of [-1, 1]) {
        orb(color, side * 1.0, 0.82, 1.07, 0.3, 0.3, 0.62);
        orb(color, side * 1.0, 0.82, -1.03, 0.3, 0.3, 0.55);
        panel('#18171d', side * 0.98, 0.55, 0.02, 0.3, 0.06, 1.3);
        tube(chrome, side * 0.62, 1.15, 1.6, 0.14, 0.12, 0, X);
        orb('#fffbe0', side * 0.62, 1.15, 1.67, 0.11, 0.11, 0.03);
        panel(chrome, side * 0.3, 1.2, 0.95, 0.04, 0.02, 1.7);
      }
      tube('#12141f', 0, 1.0, -1.5, 0.36, 0.2, 0, X, 0, 18);
      ring(snow, 0, 1.0, -1.62, 0.25, 0.045);
      ring(chrome, 0, 1.0, -1.63, 0.14, 0.03);
      panel(chrome, 0, 0.62, 1.88, 1.7, 0.08, 0.08);
      return;
    }
    case 8: {
      // 지휘 장갑차: 장갑판, 리벳, 안테나와 깃발
      panel(color, 0, 0.8, 0.05, 1.6, 0.6, 3.0);
      panel('#2a3a4c', 0, 1.02, 1.05, 1.4, 0.3, 1.0, 0, 0.3);
      for (const side of [-1, 1]) {
        panel('#2a3a4c', side * 0.98, 0.95, 0.02, 0.12, 0.3, 3.0);
        for (let i = 0; i < 6; i++) orb('#9aa3b5', side * 1.05, 0.95, -1.2 + i * 0.48, 0.04, 0.04, 0.04);
      }
      tube('#9aa3b5', -0.55, 2.0, -1.35, 0.025, 2.0);
      panel(accent, -0.4, 2.75, -1.35, 0.3, 0.2, 0.02);
      panel(color, -0.4, 2.75, -1.34, 0.12, 0.08, 0.025);
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        spike(gold, Math.sin(a) * 0.07, 1.07 + Math.cos(a) * 0.07, 1.6, 0.04, 0.12, -a, 0.3);
      }
      panel('#2a3a4c', 0, 1.32, -1.4, 1.2, 0.35, 0.6);
      for (const side of [-1, 1]) tube('#9aa3b5', side * 0.3, 1.38, -1.0, 0.05, 0.5, 0, X);
      headlights(s, 0.82, 1.6, 0.55, '#bfefff');
      return;
    }
    case 9: {
      // 네온 캣 카트: 고양이 귀 핀, 꼬리 안테나, 수염
      orb(color, 0, 0.82, 0.25, 0.8, 0.42, 1.55);
      panel(color, 0, 0.8, -0.6, 1.45, 0.52, 1.5);
      orb('#ff9ccd', 0, 0.86, 1.78, 0.09, 0.07, 0.06);
      for (const side of [-1, 1]) {
        for (let i = -1; i <= 1; i++) panel('#2a2440', side * 0.55, 0.85 + i * 0.07, 1.55, 0.35, 0.02, 0.02, side * i * 0.15, 0, -side * 0.5);
        spike(color, side * 0.55, 1.55, -1.35, 0.22, 0.6, -side * 0.35);
        spike('#2f6dff', side * 0.55, 1.52, -1.31, 0.11, 0.38, -side * 0.35);
        orb('#3ff5ff', side * 0.3, 1.02, 1.4, 0.1, 0.08, 0.05);
      }
      ring('#2f6dff', 0.4, 2.0, -1.5, 0.45, 0.05, 0.2, 0, X, Math.PI * 1.1);
      orb(color, -0.05, 2.38, -1.52, 0.09, 0.09, 0.09);
      panel(color, 0, 1.3, -1.5, 1.6, 0.09, 0.42, 0, 0.12);
      return;
    }
    default: {
      // 꽃밭 버기: 데님 패널 26번, 화분, 물뿌리개 배기구
      panel(color, 0, 0.78, 0.05, 1.55, 0.55, 3.0);
      panel('#3d6fb5', 0, 1.06, 0.9, 1.2, 0.04, 1.2);
      for (const side of [-1, 1]) panel('#e0e6f5', side * 0.6, 1.08, 0.9, 0.03, 0.02, 1.15);
      // 2
      panel(snow, -0.12, 1.1, 1.18, 0.16, 0.02, 0.04);
      panel(snow, -0.05, 1.1, 1.08, 0.04, 0.02, 0.14);
      panel(snow, -0.12, 1.1, 0.98, 0.16, 0.02, 0.04);
      panel(snow, -0.19, 1.1, 0.88, 0.04, 0.02, 0.14);
      panel(snow, -0.12, 1.1, 0.78, 0.16, 0.02, 0.04);
      // 6
      panel(snow, 0.15, 1.1, 1.18, 0.16, 0.02, 0.04);
      panel(snow, 0.08, 1.1, 0.98, 0.04, 0.02, 0.44);
      panel(snow, 0.15, 1.1, 0.98, 0.16, 0.02, 0.04);
      panel(snow, 0.22, 1.1, 0.88, 0.04, 0.02, 0.14);
      panel(snow, 0.15, 1.1, 0.78, 0.16, 0.02, 0.04);
      for (const side of [-1, 1]) {
        tube('#b86a3c', side * 0.62, 1.15, 1.45, 0.16, 0.25, 0, 0, 0, 12, 0.12);
        for (let i = 0; i < 5; i++) {
          const a = (i * Math.PI * 2) / 5;
          orb(side > 0 ? '#ffd84a' : '#ff9ccd', side * 0.62 + Math.cos(a) * 0.08, 1.42, 1.45 + Math.sin(a) * 0.08, 0.06, 0.03, 0.06);
        }
        orb(gold, side * 0.62, 1.44, 1.45, 0.04, 0.03, 0.04);
        orb('#55b36a', side * 0.62, 1.3, 1.45, 0.1, 0.06, 0.1);
      }
      wing(s, color, '#ffd84a', 1.38, -1.5, 2.1);
      tube('#8fc6e8', 0.62, 1.05, -1.25, 0.22, 0.4, 0, 0, 0, 14);
      tube('#8fc6e8', 0.62, 1.18, -0.95, 0.04, 0.5, 0, 0.9);
      for (let i = -2; i <= 2; i++) orb(i % 2 ? '#ffd6ea' : '#fff38a', i * 0.42, 1.5, -1.5, 0.07, 0.05, 0.07);
      headlights(s, 0.84, 1.55, 0.52, '#fffbd0');
      return;
    }
  }
}

export function buildBody(id: number, color: string, accent: string) {
  const s = sculpt();
  chassis(s, color);
  body(s, id, color, accent);
  return s.bake();
}
