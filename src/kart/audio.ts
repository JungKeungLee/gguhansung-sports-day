// 카트 레이싱 전용 사운드: WebAudio 로 실시간 합성하는 맵별 BGM·긴장 BGM·효과음.
// 설정(BGM·효과음 볼륨, 음소거)은 카트 전용 키에 저장해 다른 게임 설정과 분리한다.

export interface KartSoundSettings {
  bgm: number;
  sfx: number;
  muted: boolean;
}
const KEY = 'gguhansung.kart.sound';
const DEFAULTS: KartSoundSettings = { bgm: 0.01, sfx: 0.01, muted: false };
const clamp01 = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : d);
function load(): KartSoundSettings {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    // Only cap legacy preferences. Subsequent slider changes remain user-controlled.
    if (v?.onePercentDefaults !== true) {
      v.bgm = typeof v.bgm === 'number' && v.bgm >= 0 ? Math.min(v.bgm, 0.01) : 0.01;
      v.sfx = typeof v.sfx === 'number' && v.sfx >= 0 ? Math.min(v.sfx, 0.01) : 0.01;
    }
    return { bgm: clamp01(v.bgm, DEFAULTS.bgm), sfx: clamp01(v.sfx, DEFAULTS.sfx), muted: v.muted === true };
  } catch {
    return { ...DEFAULTS };
  }
}
let settings = load();
const listeners = new Set<(s: KartSoundSettings) => void>();

let ctx: AudioContext | null = null;
let music: GainNode | null = null;
let fx: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

function apply() {
  if (!ctx || !music || !fx) return;
  const now = ctx.currentTime;
  music.gain.setTargetAtTime(settings.muted ? 0 : settings.bgm * 0.42, now, 0.05);
  fx.gain.setTargetAtTime(settings.muted ? 0 : settings.sfx * 0.9, now, 0.05);
}
function audio() {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }
  try {
    ctx = new AudioContext();
  } catch {
    return null;
  }
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  comp.connect(ctx.destination);
  music = ctx.createGain();
  fx = ctx.createGain();
  music.gain.value = fx.gain.value = 0;
  music.connect(comp);
  fx.connect(comp);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  apply();
  return ctx;
}

// ───────── 합성 도구 ─────────
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
function voice(
  bus: GainNode,
  at: number,
  freq: number,
  dur: number,
  type: OscillatorType,
  vol: number,
  opts: { slide?: number; cutoff?: number; attack?: number; detune?: number } = {},
) {
  const c = ctx!;
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (opts.slide) osc.frequency.exponentialRampToValueAtTime(opts.slide, at + dur);
  if (opts.detune) osc.detune.value = opts.detune;
  const g = c.createGain();
  const a = opts.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol, at + a);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  let node: AudioNode = osc;
  if (opts.cutoff) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = opts.cutoff;
    osc.connect(f);
    node = f;
  }
  node.connect(g).connect(bus);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}
function hiss(bus: GainNode, at: number, dur: number, vol: number, type: BiquadFilterType, freq: number, sweep?: number) {
  const c = ctx!;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, at);
  if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, at + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(bus);
  src.start(at, Math.random() * 0.5);
  src.stop(at + dur + 0.02);
}

// ───────── BGM ─────────
const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
};
interface Theme {
  bpm: number;
  root: number;
  scale: keyof typeof SCALES;
  prog: number[]; // 마디별 화음 근음(음계 도수)
  lead: OscillatorType;
  bass: OscillatorType;
  bell?: boolean; // 맑은 종소리 반주
  four?: boolean; // 4비트 킥
  swing?: number;
  seed: number;
}
// 붉은밤(신스웨이브) · 황금 만(뱃노래풍) · 광산 · 빙하 · 공장 · 급행 철로 · 고분 · 로비
const THEMES: Theme[] = [
  { bpm: 140, root: 57, scale: 'minor', prog: [0, 5, 2, 6], lead: 'sawtooth', bass: 'sawtooth', four: true, seed: 3 },
  { bpm: 150, root: 62, scale: 'major', prog: [0, 3, 4, 0], lead: 'square', bass: 'triangle', swing: 0.12, seed: 11 },
  { bpm: 134, root: 52, scale: 'phrygian', prog: [0, 1, 0, 6], lead: 'square', bass: 'sawtooth', seed: 7 },
  { bpm: 146, root: 60, scale: 'major', prog: [0, 5, 3, 4], lead: 'triangle', bass: 'triangle', bell: true, seed: 5 },
  { bpm: 152, root: 53, scale: 'minor', prog: [0, 5, 6, 4], lead: 'square', bass: 'sawtooth', four: true, seed: 17 },
  { bpm: 160, root: 55, scale: 'mixolydian', prog: [0, 5, 3, 4], lead: 'square', bass: 'sawtooth', four: true, seed: 23 },
  { bpm: 138, root: 50, scale: 'harmonic', prog: [0, 5, 4, 0], lead: 'triangle', bass: 'sawtooth', bell: true, seed: 29 },
  { bpm: 120, root: 60, scale: 'major', prog: [0, 4, 5, 3], lead: 'triangle', bass: 'triangle', bell: true, seed: 31 },
];
const RHYTHMS = [
  'x.x.x...x.x.x.x.',
  'x..x..x.x...x...',
  'x...x.xxx...x.x.',
  'x.xx..x.x.x..x..',
  'x..x..x...x.xx..',
];
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
// 4마디 선율: 강박은 화음 구성음, 나머지는 음계 순차 진행. 4번째 마디는 근음으로 끝난다.
function compose(t: Theme) {
  const r = rng(t.seed);
  const bars: (number | null)[][] = [];
  const motif = RHYTHMS[Math.floor(r() * RHYTHMS.length)];
  const answer = RHYTHMS[Math.floor(r() * RHYTHMS.length)];
  let deg = 4;
  for (let b = 0; b < 4; b++) {
    const pattern = b % 2 ? answer : motif;
    const chord = t.prog[b];
    const row: (number | null)[] = [];
    for (let s = 0; s < 16; s++) {
      if (pattern[s] !== 'x') {
        row.push(null);
        continue;
      }
      if (s % 4 === 0) {
        const tones = [chord, chord + 2, chord + 4, chord + 7];
        deg = tones.reduce((best, v) => (Math.abs(v - deg) < Math.abs(best - deg) ? v : best), tones[Math.floor(r() * 3)]);
      } else deg += r() < 0.5 ? 1 : -1;
      deg = Math.max(0, Math.min(11, deg));
      row.push(b === 3 && s >= 12 ? chord + 7 : deg);
    }
    bars.push(row);
  }
  return bars;
}
function pitch(t: Theme, degree: number, octave = 0) {
  const sc = SCALES[t.scale];
  const o = Math.floor(degree / 7);
  return t.root + sc[((degree % 7) + 7) % 7] + 12 * (o + octave);
}

let theme = -1,
  tense = false,
  step = 0,
  nextAt = 0,
  timer = 0,
  melody: (number | null)[][] = [];
function schedule() {
  const c = ctx;
  if (!c || !music || theme < 0) return;
  const t = THEMES[theme];
  const bpm = t.bpm * (tense ? 1.12 : 1);
  const sixteenth = 60 / bpm / 4;
  while (nextAt < c.currentTime + 0.15) {
    const bar = Math.floor(step / 16) % 4,
      s = step % 16;
    const at = nextAt + (s % 2 ? (t.swing ?? 0) * sixteenth : 0);
    const chord = tense && bar % 2 ? t.prog[bar] - 1 : t.prog[bar];
    // 드럼
    const kick = t.four || tense ? s % 4 === 0 : s === 0 || s === 8 || s === 10;
    if (kick) voice(music, at, 150, 0.16, 'sine', 0.9, { slide: 42 });
    if (s === 4 || s === 12 || (tense && bar === 3 && s >= 12)) hiss(music, at, 0.14, 0.35, 'bandpass', 1900);
    if (s % (tense ? 1 : 2) === 0) hiss(music, at, 0.035, s % 4 === 2 ? 0.16 : 0.09, 'highpass', 7000);
    // 베이스: 8분음표 옥타브 왕복
    if (s % 2 === 0) voice(music, at, hz(pitch(t, chord, -1) + (s % 4 === 2 ? 12 : 0)), sixteenth * 1.7, t.bass, 0.22, { cutoff: 900 });
    // 화음 패드 (마디 첫 박)
    if (s === 0)
      for (const k of [0, 2, 4]) voice(music, at, hz(pitch(t, chord + k)), sixteenth * 15, 'sawtooth', 0.035, { cutoff: 1400, attack: 0.08, detune: k * 4 });
    // 종소리 / 긴장 아르페지오
    if ((t.bell && s % 4 === 2) || tense) {
      const k = [0, 2, 4, 7][(s >> (tense ? 0 : 2)) % 4];
      voice(music, at, hz(pitch(t, chord + k, 1)), sixteenth * 1.4, tense ? 'square' : 'sine', tense ? 0.04 : 0.07, { cutoff: tense ? 3200 : undefined });
    }
    // 선율
    const n = melody[bar][s];
    if (n !== null) {
      let len = 1;
      while (len < 4 && s + len < 16 && melody[bar][s + len] === null) len++;
      voice(music, at, hz(pitch(t, n, tense ? 1 : 0) + 12), sixteenth * len * 0.92, t.lead, 0.075, { cutoff: 2600, detune: 6 });
      voice(music, at, hz(pitch(t, n, tense ? 1 : 0) + 12), sixteenth * len * 0.92, t.lead, 0.04, { cutoff: 2600, detune: -8 });
    }
    step++;
    nextAt += sixteenth;
  }
}

// ───────── 엔진·드리프트 루프 ─────────
let engine: { osc: OscillatorNode; sub: OscillatorNode; gain: GainNode; drift: GainNode; filter: BiquadFilterNode } | null = null;
function ensureEngine() {
  const c = ctx;
  if (!c || !fx || engine) return engine;
  const osc = c.createOscillator();
  osc.type = 'sawtooth';
  const sub = c.createOscillator();
  sub.type = 'square';
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 700;
  const gain = c.createGain();
  gain.gain.value = 0;
  osc.connect(filter);
  sub.connect(filter);
  filter.connect(gain).connect(fx);
  const noise = c.createBufferSource();
  noise.buffer = noiseBuf;
  noise.loop = true;
  const band = c.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 2600;
  band.Q.value = 3;
  const drift = c.createGain();
  drift.gain.value = 0;
  noise.connect(band).connect(drift).connect(fx);
  osc.start();
  sub.start();
  noise.start();
  engine = { osc, sub, gain, drift, filter };
  return engine;
}

export const kartSound = {
  get settings() {
    return settings;
  },
  set(patch: Partial<KartSoundSettings>) {
    settings = { ...settings, ...patch };
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...settings, onePercentDefaults: true }));
    } catch {
      /* 저장 불가 환경은 무시 */
    }
    apply();
    listeners.forEach((f) => f(settings));
  },
  subscribe(f: (s: KartSoundSettings) => void) {
    listeners.add(f);
    return () => listeners.delete(f);
  },
  /** 사용자 입력 시점에 호출: 오디오 컨텍스트 활성화 */
  unlock() {
    audio();
  },
  /** BGM 전환: 0~6 맵, 7 로비 / tense 는 마지막 바퀴 */
  music(next: number, nextTense = false) {
    const c = audio();
    if (!c) return;
    if (next === theme && nextTense === tense) return;
    const fresh = next !== theme;
    theme = next;
    tense = nextTense;
    melody = compose(THEMES[theme]);
    if (fresh) {
      step = 0;
      nextAt = c.currentTime + 0.08;
    } else step = Math.ceil(step / 16) * 16; // 마디 경계에서 전환
    if (!timer) timer = window.setInterval(schedule, 25);
  },
  stopMusic() {
    theme = -1;
    if (timer) window.clearInterval(timer);
    timer = 0;
  },
  /** 매 프레임: 중계 중인 카트의 속도·드리프트 */
  drive(speed: number, drifting: boolean, boosting: boolean, on: boolean) {
    const e = ensureEngine();
    if (!e || !ctx) return;
    const now = ctx.currentTime;
    const base = 46 + speed * 2.2 + (boosting ? 26 : 0);
    e.osc.frequency.setTargetAtTime(base, now, 0.08);
    e.sub.frequency.setTargetAtTime(base / 2, now, 0.08);
    e.filter.frequency.setTargetAtTime(500 + speed * 22 + (boosting ? 900 : 0), now, 0.1);
    e.gain.gain.setTargetAtTime(on ? 0.05 + (boosting ? 0.03 : 0) : 0, now, 0.12);
    e.drift.gain.setTargetAtTime(on && drifting ? 0.07 : 0, now, 0.06);
  },
  silence() {
    if (!engine || !ctx) return;
    engine.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    engine.drift.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  },
  cue(name: 'countdown' | 'go' | 'lap' | 'final' | 'item' | 'boost' | 'fall' | 'hit' | 'skill' | 'kkuro' | 'winner' | 'shutter') {
    const c = audio();
    const bus = fx;
    if (!c || !bus) return;
    const at = c.currentTime + 0.01;
    switch (name) {
      case 'countdown':
        voice(bus, at, 660, 0.18, 'square', 0.12);
        return;
      case 'go':
        voice(bus, at, 1320, 0.45, 'square', 0.13);
        voice(bus, at, 990, 0.45, 'square', 0.08);
        return;
      case 'lap':
        [76, 81, 88].forEach((m, i) => voice(bus, at + i * 0.09, hz(m), 0.32, 'square', 0.1, { cutoff: 4000 }));
        hiss(bus, at, 0.4, 0.12, 'highpass', 6000);
        return;
      case 'final':
        [67, 71, 74, 79].forEach((m, i) => voice(bus, at + i * 0.11, hz(m), 0.5, 'sawtooth', 0.09, { cutoff: 3000 }));
        voice(bus, at + 0.46, hz(79), 0.9, 'square', 0.1, { cutoff: 3600 });
        hiss(bus, at + 0.44, 1.1, 0.2, 'highpass', 5000);
        voice(bus, at + 0.44, 110, 0.6, 'sine', 0.5, { slide: 40 });
        return;
      case 'item':
        [84, 88, 91, 96].forEach((m, i) => voice(bus, at + i * 0.045, hz(m), 0.16, 'triangle', 0.12));
        return;
      case 'boost':
        hiss(bus, at, 0.6, 0.25, 'bandpass', 600, 4200);
        voice(bus, at, 180, 0.5, 'sawtooth', 0.07, { slide: 520, cutoff: 1800 });
        return;
      case 'fall':
        voice(bus, at, 700, 0.9, 'triangle', 0.12, { slide: 90 });
        hiss(bus, at + 0.7, 0.4, 0.2, 'lowpass', 500);
        return;
      case 'hit':
        voice(bus, at, 160, 0.22, 'square', 0.12, { slide: 60, cutoff: 900 });
        hiss(bus, at, 0.18, 0.2, 'lowpass', 1200);
        return;
      case 'skill':
        voice(bus, at, 520, 0.25, 'square', 0.07, { slide: 1560, cutoff: 3500 });
        return;
      case 'kkuro':
        voice(bus, at, 90, 0.9, 'sawtooth', 0.1, { slide: 55, cutoff: 600 });
        voice(bus, at + 0.1, 70, 0.8, 'square', 0.06, { slide: 45, cutoff: 400 });
        return;
      case 'winner':
        [72, 76, 79, 84, 79, 84].forEach((m, i) => voice(bus, at + i * 0.13, hz(m), i > 3 ? 0.7 : 0.2, 'square', 0.1, { cutoff: 3600 }));
        hiss(bus, at + 0.52, 1.4, 0.18, 'highpass', 5000);
        return;
      case 'shutter':
        hiss(bus, at, 0.08, 0.3, 'highpass', 3000);
        hiss(bus, at + 0.09, 0.06, 0.2, 'highpass', 4000);
        return;
    }
  },
};
