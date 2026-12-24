import { gridSlot, introLength, liveFabric, spotSeconds, subject } from './broadcast';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CHARACTERS } from '../game/characters';
import { assetUrl } from '../game/images';
import { randomSeed } from '../game/rng';
import { Avatar } from '../ui/Avatar';
import { kartSound } from './audio';
import { LapBanner, SoundPanel, Status } from './hud';
import { boosts, kartNames } from './karts';
import {
  courses,
  createRace,
  descriptions,
  type Mode,
  gaugeSeconds,
  launchDuration,
  raceClock,
  tunnelFactor,
  powers,
  type Race,
} from './race';
import { makeView } from './view';
import './kart.css';

// Approximate first-place time from 11-driver simulations at the default 2× setting.
function estimate(id: number, mode: Mode, laps: number) {
  if (id === 4) return mode === 'speed' ? '3분 25초' : '4분 05초';
  const times = id === 1 ? [20, 38, 13, 26] : [30, 60, 22, 44];
  const s = times[(mode === 'speed' ? 2 : 0) + laps - 1];
  return s === 60 ? '1분' : s + '초';
}
function speedLabel(c: Race['cars'][number], time: number) {
  if (time < launchDuration && c.boost > time) return '출발 부스터';
  if (c.finish) return '완주';
  if (c.rampStart >= 0) return c.missAt >= 0 ? '벽 충돌' : '2층 도전';
  if (c.slow > time) return '감속';
  if (c.full > time) return c.drift ? '드리프트 부스트' : '부스터';
  if (c.mini > time) return '순간 가속';
  if (c.upper) return '2층 주행';
  return c.drift ? (c.drift > 0 ? '◀ 좌 드리프트' : '우 드리프트 ▶') : '직선 주행';
}
const backdropKart = 'url("' + assetUrl('lobby/drivers.webp') + '")';
import { factory, stages, stageAt, layouts, track } from './track';
const available = [1, 3, factory];
const diagrams = layouts.map(({ lap }, i) => {
  const { frame, cuts } = track(i);
  const points = Array.from({ length: lap / 3 }, (_, j) => frame(j * 3).p);
  const xs = points.map((p) => p.x),
    zs = points.map((p) => p.z);
  const left = Math.min(...xs),
    top = Math.min(...zs);
  const w = Math.max(...xs) - left,
    h = Math.max(...zs) - top;
  const scale = Math.min(1200 / w, 650 / h);
  const path = (start: number, end: number, shortcut = false) => {
    let line = '';
    for (let d = start; d <= end; d += 3) {
      const { p } = frame(d, 0, 0, shortcut);
      line += (d === start ? 'M' : 'L') + Math.round(p.x) + ' ' + Math.round(p.z);
    }
    return line;
  };
  return {
    width: w, height: h,
    viewBox: [left - 24, top - 24, w + 48, h + 48].join(' '),
    x: left + w / 2,
    y: top + h / 2,
    scale,
    main: path(0, lap) + 'Z',
    bridges: cuts.map((c) => path(c.start, c.end, true)).join(''),
  };
});
const all = CHARACTERS.map((_, id) => id);
const stamp = (t: number) => {
  const ms = Math.round(t * 1000);
  return Math.floor(ms / 60000) + ':' + ((ms % 60000) / 1000).toFixed(3).padStart(6, '0');
};
const backdrop = (index: number) =>
  'url("' +
  assetUrl(
    'backgrounds/grandstand_' +
      ['night', 'day', 'night', 'winter', 'space', 'blossom', 'volcano'][index] +
      '.webp',
  ) +
  '")';

function Circuit({
  race,
  done,
  fabrics,
}: {
  fabrics: Map<number, HTMLCanvasElement>;
  race: Race;
  done: (photo: string) => void;
}) {
  const { lap } = race.route.layout;
  const canvas = useRef<HTMLCanvasElement>(null);
  const options = useRef({
    seconds: 0,
    skip: false,
    speed: 2,
    follow: -1,
    high: false,
    front: false,
    paused: false,
  });
  const [, render] = useState(0);
  const [fallback, setFallback] = useState(false);
  const [count, setCount] = useState(3);
  const [intro, setIntro] = useState(true);
  const [spot, setSpot] = useState(0);
  const opt = options.current;
  const [banner, setBanner] = useState({ text: '', final: false, stamp: 0 });
  const clock = useRef(raceClock(race)).current;
  const order = race.sorted();
  const { car: focus, zone } = subject(order, race.goal, opt.seconds, opt.follow);
  useEffect(() => {
    const screen = canvas.current!;
    const webgl = screen.getContext('webgl2', { alpha: true, antialias: true });
    const view = webgl ? makeView(screen, race) : null;
    const ctx = view ? null : screen.getContext('2d');
    const diagram = diagrams[race.map];
    const paths = ctx ? [new Path2D(diagram.main), new Path2D(diagram.bridges)] : null;
    setFallback(!view);
    const laps = race.goal / lap;
    kartSound.music(race.map);
    // 바퀴 연출 상태: 선두가 완주한 바퀴 수, 예약된 FINAL LAP, 배너 숨김 시각
    let shownLap = 0,
      finalAt = 0,
      hideAt = 0;
    // 중계 중인 카트의 직전 상태 (효과음 트리거)
    const heard = { id: -1, pickup: 0, boost: false, falling: false, struck: 0 };
    let handle = 0,
      last = performance.now(),
      timer = -3 - introLength(race.cars.length),
      message = '',
      photo = '',
      finishAt = 0,
      lastUI = 0;

    function frame(now: number) {
      const elapsed = Math.max(0, (now - last) / 1000);
      const delta = clock.left !== null ? elapsed : Math.min(0.25, elapsed);
      last = now;
      if (opt.paused || document.hidden) {
        kartSound.silence();
        handle = requestAnimationFrame(frame);
        return;
      }
      view?.dress(fabrics);
      if (timer < -3) {
        timer = opt.skip ? -3 : timer + delta;
        if (timer < -3) {
          const shown = timer + 3 + introLength(race.cars.length);
          setSpot(Math.floor(shown / spotSeconds));
          view?.introduce(shown);
          handle = requestAnimationFrame(frame);
          return;
        }
        timer = -3;
        setIntro(false);
        kartSound.cue('countdown');
      }
      if (timer < 0) {
        timer += delta;
        const before = Math.ceil(-(timer - delta));
        setCount(Math.max(0, Math.ceil(-timer)));
        if (timer >= 0) {
          race.launch();
          kartSound.cue('go');
        } else if (Math.ceil(-timer) < before) kartSound.cue('countdown');
      } else {
        if (!finishAt) opt.seconds += delta;
        clock.advance(delta, opt.speed);
        if (clock.done && !finishAt) finishAt = now;
      }
      const ranked = race.sorted();
      const { car, zone } = subject(ranked, race.goal, opt.seconds, opt.follow);
      // 바퀴 완료·마지막 바퀴 연출 (1바퀴 경기는 기존 결승 연출만)
      const leaderLap = Math.floor(Math.max(0, ranked[0].d) / lap);
      if (laps > 1 && leaderLap > shownLap && leaderLap < laps) {
        shownLap = leaderLap;
        setBanner({ text: leaderLap + ' LAP 완료!', final: false, stamp: now });
        kartSound.cue('lap');
        hideAt = now + 1500;
        if (leaderLap === laps - 1) finalAt = now + 1150;
      }
      if (finalAt && now >= finalAt) {
        finalAt = 0;
        setBanner({ text: 'FINAL LAP', final: true, stamp: now });
        kartSound.cue('final');
        kartSound.music(race.map, true);
        hideAt = now + 1900;
      }
      if (hideAt && now >= hideAt) {
        hideAt = 0;
        setBanner((b) => ({ ...b, text: '' }));
      }
      // 엔진·드리프트 루프와 중계 카트 효과음
      const racing = timer >= 0 && !finishAt && !car.finish;
      kartSound.drive(car.v, !!car.drift, car.boost > race.time, racing);
      if (heard.id !== car.id)
        Object.assign(heard, {
          id: car.id,
          pickup: car.pickup,
          boost: car.boost > race.time,
          falling: car.falling,
          struck: car.struck,
        });
      else if (racing) {
        if (car.pickup !== heard.pickup) kartSound.cue('item');
        const boosting = car.boost > race.time;
        if (boosting && !heard.boost) kartSound.cue('boost');
        if (car.falling && !heard.falling) kartSound.cue('fall');
        else if (car.struck !== heard.struck) kartSound.cue('hit');
        Object.assign(heard, {
          pickup: car.pickup,
          boost: boosting,
          falling: car.falling,
          struck: car.struck,
        });
      }
      const capture = !photo && ranked[0].finish > 0;
      if (view)
        view.draw(
          capture ? ranked[0].id : car.id,
          capture || opt.high,
          capture,
          opt.follow < 0 && zone === '선두',
          !capture && opt.front,
        );
      if (ctx && paths) {
        ctx.clearRect(0, 0, screen.width, screen.height);
        ctx.save();
        ctx.translate(720, 440);
        ctx.scale(diagram.scale, diagram.scale);
        ctx.translate(-diagram.x, -diagram.y);
        ctx.strokeStyle = '#383752';
        ctx.lineWidth = 2 * race.limit + 5;
        ctx.stroke(paths[0]);
        ctx.strokeStyle = '#22ac99';
        ctx.lineWidth = 12;
        ctx.stroke(paths[1]);
        ctx.restore();
        for (const c of ranked) {
          const { p } = race.route.frame(c.d, c.x, 0, c.shortcut);
          const x = 720 + (p.x - diagram.x) * diagram.scale,
            y = 440 + (p.z - diagram.y) * diagram.scale;
          ctx.fillStyle = c.def.color;
          ctx.beginPath();
          ctx.arc(x, y, 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'white';
          ctx.font = 'bold 24px sans-serif';
          ctx.fillText(c.def.name, x - 30, y - 26);
        }
      }
      if (capture) {
        photo = screen.toDataURL('image/png');
        kartSound.cue('shutter');
      }
      if (message !== race.message) {
        message = race.message;
        if (message.startsWith('꾸로')) kartSound.cue('kkuro');
        else if (message) kartSound.cue('skill');
      }
      if (now - lastUI > 80) {
        render((n) => n + 1);
        lastUI = now;
      }
      if (finishAt && now - finishAt > 850) {
        kartSound.silence();
        kartSound.cue('winner');
        kartSound.music(7);
        done(photo);
        return;
      }
      handle = requestAnimationFrame(frame);
    }
    const resetTime = () => {
      last = performance.now();
    };
    document.addEventListener('visibilitychange', resetTime);
    handle = requestAnimationFrame(frame);
    return () => {
      document.removeEventListener('visibilitychange', resetTime);
      cancelAnimationFrame(handle);
      kartSound.silence();
      view?.dispose();
    };
  }, [race, done, opt, fabrics, lap, clock]);
  const map = diagrams[race.map];
  const zoom = Math.min(252 / map.width, 162 / map.height);
  const lapNo = Math.min(race.goal / lap, Math.floor(Math.max(0, focus.d) / lap) + 1);
  return (
    <div className="kg-live">
      <section
        className="kg-view"
        style={{
          backgroundImage: intro
            ? 'radial-gradient(ellipse at top,var(--sky),#101427 84%)'
            : backdrop(race.map),
          backgroundSize: intro ? 'cover' : undefined,
        }}
      >
        <canvas ref={canvas} width="1440" height="864" />
        {intro ? (
          <div className="kg-parade">
            <h2>출전 드라이버　·　{race.cars.length}명</h2>
            <button
              onClick={() => {
                opt.skip = true;
              }}
            >
              소개 건너뛰기 ▶
            </button>
            {spot < race.cars.length && (
              <div
                className="kg-spot"
                key={spot}
                style={{ '--tone': race.cars[spot].def.color } as CSSProperties}
              >
                <small>
                  DRIVER {String(spot + 1).padStart(2, '0')} / {race.cars.length}
                </small>
                <b>{race.cars[spot].def.name}</b>
                <span>{kartNames[race.cars[spot].id]}</span>
                <em>
                  <i
                    style={{
                      background: `linear-gradient(90deg, ${boosts[race.cars[spot].id][0]}, ${boosts[race.cars[spot].id][1]})`,
                    }}
                  />
                  {race.mode === 'speed' ? '드리프트 부스터' : powers[race.cars[spot].id]}
                </em>
              </div>
            )}
            {spot >= race.cars.length &&
              race.cars.map((c, i) => {
                const { x, y } = gridSlot(i, race.cars.length);
                return (
                  <div
                    key={c.id}
                    style={{ left: 720 + x * 60, top: 432 - y * 60 + 110, borderColor: c.def.color }}
                  >
                    {fallback && <Avatar def={c.def} size={142} art="profile" />}
                    {fabrics.has(c.id) && <em>LIVE </em>}
                    {c.def.name}
                  </div>
                );
              })}
          </div>
        ) : (
          <>
            {!fallback && <div className="kg-radar">
              <svg viewBox="0 0 286 196" role="img" aria-label="실시간 코스와 선수 위치">
                <g transform={`translate(143 98) scale(${zoom}) translate(${-map.x} ${-map.y})`}>
                  <path d={map.main} stroke="#afbcd9" strokeWidth={4 / zoom} fill="none"/>
                  <path d={map.bridges} stroke="#46f2cd" strokeWidth={3 / zoom} fill="none"/>
                  {[...order].reverse().sort((a,b)=>Number(a===focus)-Number(b===focus)).map(c=>{
                    const {p}=race.route.frame(c.d,c.x,0,c.shortcut);
                    const leader=c===order[0];
                    return <g key={c.id} transform={`translate(${p.x} ${p.z}) scale(${1/zoom})`}>
                      {c===focus && <circle r="11" fill="none" stroke="white" strokeWidth="2.5"/>}
                      <circle r={leader?7:5} fill={leader?'#ffd34a':c.def.color} stroke="#090e22" strokeWidth="1.6"/>
                      {leader && <text y="4" textAnchor="middle" fontSize="11" fontWeight="900" fill="#151126">1</text>}
                    </g>
                  })}
                </g>
              </svg>
              <div><b>● 선두</b>　◎ {focus.def.name}</div>
            </div>}
            <div className="kg-info">
              LAP {lapNo} / {race.goal / lap}　 ·　{stamp(opt.seconds)}
            </div>
            {clock.left !== null ? (
              <div className={'kg-deadline' + (clock.left <= 3 ? ' urgent' : '')} role="timer">
                {clock.done
                  ? '경기 종료'
                  : '완주 마감 ' + (Math.ceil(clock.left * 10) / 10).toFixed(1) + '초'}
              </div>
            ) : race.map === factory && count === 0 ? (
              <div className="kg-sector">
                {stageAt(focus.d / lap) + 1}/7　{stages[stageAt(focus.d / lap)]}　·　
                {Math.floor((Math.max(0, focus.d) / lap) * 100)}%　·　{Math.ceil(lap - Math.max(0, focus.d))}m
                남음
              </div>
            ) : null}
            <div className="kg-tools">
              <button
                onClick={() => {
                  opt.paused = !opt.paused;
                  render((n) => n + 1);
                }}
              >
                {opt.paused ? '계속' : '일시정지'}
              </button>
              <button
                onClick={() => {
                  opt.speed = opt.speed === 1 ? 2 : 1;
                  render((n) => n + 1);
                }}
              >
                {opt.speed}×
              </button>
              {!fallback && (
                <button
                  onClick={() => {
                    opt.high = false;
                    opt.front = !opt.front;
                    render((n) => n + 1);
                  }}
                >
                  {opt.front ? '후방 시점' : '정면 시점'}
                </button>
              )}
              {!fallback && (
                <button
                  onClick={() => {
                    opt.front = false;
                    opt.high = !opt.high;
                    render((n) => n + 1);
                  }}
                >
                  {opt.high ? '추적 시점' : '항공 시점'}
                </button>
              )}
            </div>
            {(opt.paused || count > 0 || race.time < launchDuration) && (
              <strong
                className="kg-go"
                style={
                  count > 1
                    ? { top: '24%', left: '17%', fontSize: 112 }
                    : !count && !opt.paused
                      ? {
                          top: '22%',
                          fontSize: 52,
                          color: '#9dffff',
                          fontStyle: 'italic',
                          whiteSpace: 'nowrap',
                          textShadow: '0 3px 0 #0649ac,0 0 22px #00afff',
                        }
                      : undefined
                }
              >
                {opt.paused ? '일시정지' : count || 'GO!　출발 부스터 »'}
              </strong>
            )}
            <LapBanner {...banner} />
            {clock.left === null && race.message && (
              <div className="kg-event" style={race.map === factory ? { top: 165 } : undefined}>
                {fallback && race.message.startsWith('꾸로') && (
                  <img src={assetUrl('kkuro/quake.webp')} alt="" />
                )}
                {race.message}
              </div>
            )}
            {race.time - focus.pickup < 1.15 && (
              <div className="kg-loot" key={focus.pickup}>
                ✦ {focus.reward}
              </div>
            )}
            {race.mode === 'speed' && !focus.finish && (
              <div className="kg-meter">
                <span>{speedLabel(focus, race.time)}</span>
                <meter max={gaugeSeconds} value={focus.stock === 2 ? gaugeSeconds : focus.charge} />
                부스터 {focus.stock}/2
              </div>
            )}
            <div className="kg-speed">
              <small>{zone}</small>　
              {focus.rampStart >= 0
                ? focus.missAt >= 0
                  ? '벽 충돌 · 1층 복귀　'
                  : '2층 도전　'
                : focus.upper
                  ? '2층 고가도로　'
                  : focus.tunnel
                    ? '터널 가속　'
                    : focus.shortcut
                      ? '↗ 지름길　'
                      : ''}
              {focus.def.name}　<b>{Math.round(focus.v * 3.6 * (focus.tunnel ? tunnelFactor : 1))}</b> km/h　
              {focus.falling
                ? '추락 중'
                : race.time - focus.returned < 1.5
                  ? '코스 복귀'
                  : focus.slow > race.time
                    ? '감속'
                    : focus.boost > race.time
                      ? 'BOOST'
                      : focus.drift
                        ? 'DRIFT'
                        : ''}
            </div>
            <progress max={race.goal} value={Math.max(0, focus.d)} />
          </>
        )}
      </section>
      <aside>
        <h2>{intro ? '출발 순서' : '실시간 순위'}</h2>
        <button
          aria-pressed={opt.follow === -1}
          onClick={() => {
            opt.follow = -1;
          }}
        >
          자동 중계
        </button>
        {order.map((c, i) => (
          <button
            key={c.id}
            disabled={!!c.finish || c.retired}
            aria-pressed={focus.id === c.id}
            onClick={() => {
              opt.follow = c.id;
            }}
          >
            <b>{i + 1}</b>
            <Avatar def={c.def} size={48} art="profile" />
            <span className="kg-who">
              {c.def.name}
              {intro ? (
                <small>{fabrics.has(c.id) ? 'LIVE' : '대기'}</small>
              ) : c.retired ? (
                <small>RETIRE</small>
              ) : race.mode === 'speed' ? (
                <small className="kg-nitro">
                  {c.finish ? (
                    '완주'
                  ) : (
                    <>
                      <meter max={gaugeSeconds} value={c.stock === 2 ? gaugeSeconds : c.charge} /> ×{c.stock}
                      　{speedLabel(c, race.time)}
                    </>
                  )}
                </small>
              ) : c.upper || c.rampStart >= 0 ? (
                <small>{c.upper ? '2층 주행' : c.missAt >= 0 ? '벽 충돌 · 1층 복귀' : '2층 도전'}</small>
              ) : (
                <Status c={c} time={race.time} />
              )}
            </span>
          </button>
        ))}
      </aside>
    </div>
  );
}

const podium3d = typeof document !== 'undefined' && !!document.createElement('canvas').getContext('webgl2');
// 시상식 3D 단상 (WebGL 미지원 환경은 기존 일러스트로 대체)
function Podium({ cars }: { cars: Race['cars'] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef(cars);
  latest.current = cars;
  const ids = cars.map((c) => c.id).join();
  useEffect(() => {
    const cars = latest.current;
    if (!ref.current || !podium3d) return;
    let stop: (() => void) | undefined,
      alive = true;
    void import('./podium').then(({ mountPodium }) => {
      if (alive && ref.current) stop = mountPodium(ref.current, cars);
    });
    return () => {
      alive = false;
      stop?.();
    };
  }, [ids]);
  return podium3d ? <canvas ref={ref} className="kg-stage3d" width={1080} height={430} /> : null;
}

export default function Kart({ home }: { home: () => void; sound?: () => void }) {
  const [fabrics] = useState(() => new Map<number, HTMLCanvasElement>());
  const [panel, setPanel] = useState(false);
  // 카트 전용 사운드: 화면에 들어오면 로비 음악, 나가면 정지
  useEffect(() => {
    const wake = () => {
      kartSound.unlock();
      if (!document.querySelector('.kg-live')) kartSound.music(7);
    };
    window.addEventListener('pointerdown', wake, true);
    return () => {
      window.removeEventListener('pointerdown', wake, true);
      kartSound.stopMusic();
      kartSound.silence();
    };
  }, []);
  const [, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    for (const [id, c] of CHARACTERS.entries()) {
      liveFabric(c.id, controller.signal)
        .then((tile) => {
          if (!tile || controller.signal.aborted) return;
          fabrics.set(id, tile);
          refresh((n) => n + 1);
        })
        .catch(() => {
          /* Offline channels use the original suit. */
        });
    }
    return () => controller.abort();
  }, [fabrics]);
  const [ids, select] = useState(all);
  const [mode, setMode] = useState<Mode>('item');
  const [map, choose] = useState(1);
  const [preferredLaps, setLaps] = useState(2);
  const laps = map === factory ? 1 : preferredLaps;
  const [race, setRace] = useState<Race | null>(null);
  const [photo, setPhoto] = useState('');
  const start = () => {
    kartSound.unlock();
    setPhoto('');
    setRace(createRace(ids, map, laps, randomSeed(), mode));
  };
  const course = courses[map];
  return (
    <div className="kg" style={{ '--glow': course.neon, '--sky': course.sky } as CSSProperties}>
      <header>
        <div>
          <span>GGUHANSUNG　/　GRAND PRIX</span>
          <h1>꾸한성 카트 레이싱</h1>
        </div>
        <h2>
          {race
            ? (mode === 'speed' ? '스피드전 · ' : '아이템전 · ') + course.name + '　 ·　' + laps + ' LAP'
            : '드라이버 선택　' + ids.length + ' / 11'}
        </h2>
        <button onClick={() => setPanel((v) => !v)}>사운드 설정</button>
        {panel && <SoundPanel close={() => setPanel(false)} />}
        <button onClick={home}>메인으로</button>
      </header>
      {!race ? (
        <div className="kg-menu">
          <section>
            <div className="kg-bar">
              <h2>참가 멤버</h2>
              <button onClick={() => select(ids.length === all.length ? [] : all)}>
                {ids.length === all.length ? '전체 해제' : '전체 선택'}
              </button>
            </div>
            <div className="kg-grid">
              {CHARACTERS.map((c, i) => (
                <button
                  key={c.id}
                  title={mode === 'speed' ? kartNames[i] : descriptions[i]}
                  aria-pressed={ids.includes(i)}
                  onClick={() => select(ids.includes(i) ? ids.filter((v) => v !== i) : [...ids, i])}
                  style={{ '--tone': c.color } as CSSProperties}
                >
                  {fabrics.has(i) && (
                    <em className="kg-live-badge" title="방송 썸네일 패턴 적용">
                      LIVE
                    </em>
                  )}
                  <i>{ids.includes(i) ? '✓' : String(i + 1).padStart(2, '0')}</i>
                  <span
                    aria-hidden="true"
                    className="kg-mini"
                    style={{
                      backgroundImage: backdropKart,
                      backgroundPosition: ((i % 4) * 100) / 3 + '% ' + Math.floor(i / 4) * 50 + '%',
                    }}
                  />
                  <b>{c.name}</b>
                  <small>{kartNames[i]}</small>
                  {mode === 'item' && <small className="kg-power">{powers[i]}</small>}
                </button>
              ))}
            </div>
          </section>
          <section className="kg-options" style={{ gap: 7 }}>
            <div className="kg-bar">
              <h2>경기 방식</h2>
              <button aria-pressed={mode === 'item'} onClick={() => setMode('item')}>
                아이템전
              </button>
              <button aria-pressed={mode === 'speed'} onClick={() => setMode('speed')}>
                스피드전
              </button>
            </div>
            <p className="kg-rules">
              {mode === 'speed'
                ? '드리프트 중에도 부스터를 쓰고, 방향을 바꾸거나 코너를 빠져나올 때 순간 가속합니다. 아이템과 꾸로의 장난은 없어요.'
                : '아이템과 멤버 스킬을 사용합니다. 꾸로의 장난을 조심하세요!'}
            </p>
            {courses.map(
              (c, i) =>
                available.includes(i) && (
                  <button
                    key={c.name}
                    aria-pressed={map === i}
                    onClick={() => choose(i)}
                    style={{
                      padding: '4px 16px',
                      backgroundImage: 'linear-gradient(90deg,#111124 15%,#12112844),' + backdrop(i),
                    }}
                  >
                    <svg
                      aria-hidden="true"
                      style={{
                        float: 'right',
                        width: i === factory ? 160 : 132,
                        height: i === factory ? 118 : 86,
                        background: '#081225cf',
                        borderRadius: 12,
                      }}
                      viewBox={diagrams[i].viewBox}
                      fill="none"
                      strokeLinecap="round"
                    >
                      <path d={diagrams[i].main} stroke={c.neon} strokeWidth={i === factory ? 43 : 15} />
                      <path d={diagrams[i].bridges} stroke="#7fffd0" strokeWidth={i === factory ? 30 : 10} />
                    </svg>
                    <b>{c.name}</b>
                    <span className="kg-estimate">
                      <strong>{i === 1 ? '★★☆☆☆' : i === 3 ? '★★★★☆' : '★★★★★'}</strong>　약{' '}
                      {estimate(i, mode, preferredLaps)}
                    </span>
                    <small>
                      {layouts[i].lap / 1000} km · {c.theme}
                      <br />
                      {i === factory
                        ? '2층 분기 2곳'
                        : layouts[i].forks.length
                          ? '지름길 ' + layouts[i].forks.length + '개'
                          : mode === 'speed'
                            ? '갑판 질주'
                            : '보물 가속'}
                    </small>
                  </button>
                ),
            )}
            <div className="kg-bar">
              <h2>{layouts[map].lap / 1000} km</h2>
              {map === factory ? (
                <b>1바퀴 고정</b>
              ) : (
                [1, 2].map((n) => (
                  <button key={n} aria-pressed={laps === n} onClick={() => setLaps(n)}>
                    {n}바퀴
                  </button>
                ))
              )}
            </div>
            <p>
              {map === factory
                ? '2층은 부스터 전용입니다. 속도가 부족하면 벽에 부딪혀 1층으로 떨어져요. '
                : ''}
              예상 시간은 2배속 기준이며 1등 도착 5초 뒤 마감합니다.
            </p>
            <button className="kg-start" disabled={ids.length < 2} onClick={start}>
              {ids.length < 2 ? '2명 이상 선택하세요' : ids.length + '명으로 경기 시작　▶'}
            </button>
          </section>
        </div>
      ) : !photo ? (
        <Circuit fabrics={fabrics} race={race} done={setPhoto} />
      ) : (
        <div className="kg-results">
          <section>
            <h2>우승　{race.sorted()[0].def.name}</h2>
            <Podium
              cars={race
                .sorted()
                .filter((c) => c.finish)
                .slice(0, 3)}
            />
            <div className="kg-podium">
              {[1, 0, 2].map((i) => {
                const c = race.sorted().filter((c) => c.finish)[i];
                return (
                  c && (
                    <div key={i}>
                      {!podium3d && <Avatar def={c.def} art="win" size={i === 0 ? 230 : 164} />}
                      <b>
                        {i + 1}위　{c.def.name}
                      </b>
                    </div>
                  )
                );
              })}
            </div>
            <h3>결승선 포토</h3>
            <img
              className="kg-photo"
              alt="1위 도착 순간"
              src={photo}
              style={{ backgroundImage: backdrop(map) }}
            />
          </section>
          <section>
            <h2>최종 기록</h2>
            {race.sorted().map((c, i) => (
              <div key={c.id}>
                <b>
                  {c.retired ? 'RETIRE' : i + 1 + '위'}　{c.def.name}
                </b>
                {!c.retired && c.shortcuts > 0 && (
                  <small style={{ color: '#76ffdf' }}>지름길 {c.shortcuts}회</small>
                )}
                <span style={{ color: c.retired ? '#ff887f' : undefined }}>
                  {c.retired ? Math.ceil(race.goal - c.d) + 'm 남음' : stamp(c.elapsed)}
                </span>
              </div>
            ))}
            <footer>
              <button
                onClick={() => {
                  setRace(null);
                  setPhoto('');
                }}
              >
                참가자 변경
              </button>
              <button className="kg-start" onClick={start}>
                다시 달리기
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
