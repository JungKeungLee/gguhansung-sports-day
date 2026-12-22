import { gridSlot, introSeconds, liveFabric, subject } from './broadcast';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CHARACTERS } from '../game/characters';
import { assetUrl } from '../game/images';
import { randomSeed } from '../game/rng';
import { Avatar } from '../ui/Avatar';
import { initAudio, sfx } from '../ui/sound';
import { courses, createRace, descriptions, dt, tunnelFactor, powers, type Race } from './race';
import { makeView } from './view';
import './kart.css';

const backdropKart = 'url("' + assetUrl('lobby/drivers.webp') + '")';
import { layouts, track } from './track';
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
  assetUrl('backgrounds/grandstand_' + ['night', 'day', 'night', 'winter', 'space', 'blossom', 'volcano'][index] + '.webp') +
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
  const opt = options.current;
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
    let handle = 0,
      last = performance.now(),
      timer = -3 - introSeconds,
      remaining = 0,
      message = '',
      photo = '',
      finishAt = 0,
      lastUI = 0;

    function frame(now: number) {
      const delta = Math.min(0.25, Math.max(0, (now - last) / 1000));
      last = now;
      if (opt.paused || document.hidden) {
        handle = requestAnimationFrame(frame);
        return;
      }
      view?.dress(fabrics);
      if (timer < -3) {
        timer = opt.skip ? -3 : timer + delta;
        if (timer < -3) {
          view?.introduce(timer + 3 + introSeconds);
          handle = requestAnimationFrame(frame);
          return;
        }
        timer = -3;
        setIntro(false);
        sfx.countdown();
      }
      if (timer < 0) {
        timer += delta;
        setCount(Math.max(0, Math.ceil(-timer)));
        if (timer >= 0) sfx.go();
      } else {
        opt.seconds += delta;
        remaining += delta * opt.speed;
        while (remaining >= dt && !finishAt) {
          race.step();
          remaining -= dt;
          if (race.cars.every((c) => c.finish)) finishAt = now;
          if (!photo && race.cars.some((c) => c.finish)) break;
        }
      }
      const ranked = race.sorted();
      const { car, zone } = subject(ranked, race.goal, opt.seconds, opt.follow);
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
        sfx.shutter();
      }
      if (message !== race.message) {
        message = race.message;
        if (message.startsWith('꾸로')) sfx.kkuro();
        else if (message) sfx.skill();
      }
      if (now - lastUI > 80) {
        render((n) => n + 1);
        lastUI = now;
      }
      if (finishAt && now - finishAt > 850) {
        sfx.winner();
        done(photo);
        return;
      }
      handle = requestAnimationFrame(frame);
    }
    handle = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(handle);
      view?.dispose();
    };
  }, [race, done, opt, fabrics]);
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
            {race.cars.map((c, i) => {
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
            <div className="kg-info">
              LAP {lapNo} / {race.goal / lap}　 ·　{stamp(race.time)}
            </div>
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
            {(opt.paused || count > 0 || race.time < 0.65) && (
              <strong
                className="kg-go"
                style={count > 1 ? { top: '24%', left: '17%', fontSize: 112 } : undefined}
              >
                {opt.paused ? '일시정지' : count || 'GO!'}
              </strong>
            )}
            {race.message && (
              <div className="kg-event">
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
            <div className="kg-speed">
              <small>{zone}</small>　{focus.tunnel ? '터널 가속　' : focus.shortcut ? '↗ 지름길　' : ''}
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
            disabled={!!c.finish}
            aria-pressed={focus.id === c.id}
            onClick={() => {
              opt.follow = c.id;
            }}
          >
            <b>{i + 1}</b>
            <Avatar def={c.def} size={48} art="profile" />
            {c.def.name}
            <small>
              {intro
                ? fabrics.has(c.id)
                  ? 'LIVE'
                  : '대기'
                : c.finish
                  ? '완주'
                  : c.falling
                    ? '추락'
                    : race.time - c.returned < 1.5
                      ? '복귀'
                      : c.tunnel
                        ? '가속 터널'
                        : c.shortcut
                          ? '지름길'
                          : c.shield > race.time
                            ? '실드'
                            : c.slow > race.time
                              ? '감속'
                              : c.boost > race.time
                                ? '부스트'
                                : Math.round(Math.max(0, c.d)) + 'm'}
            </small>
          </button>
        ))}
      </aside>
    </div>
  );
}

export default function Kart({ home, sound }: { home: () => void; sound: () => void }) {
  const [fabrics] = useState(() => new Map<number, HTMLCanvasElement>());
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
  const [map, choose] = useState(1);
  const [laps, setLaps] = useState(1);
  const [race, setRace] = useState<Race | null>(null);
  const [photo, setPhoto] = useState('');
  const start = () => {
    initAudio();
    setPhoto('');
    setRace(createRace(ids, map, laps, randomSeed()));
  };
  const course = courses[map];
  return (
    <div className="kg" style={{ '--glow': course.neon, '--sky': course.sky } as CSSProperties}>
      <header>
        <div>
          <span>GGUHANSUNG　/　GRAND PRIX</span>
          <h1>꾸한성 카트 레이싱</h1>
        </div>
        <h2>{race ? course.name + '　 ·　' + laps + ' LAP' : '드라이버 선택　' + ids.length + ' / 11'}</h2>
        <button onClick={sound}>사운드 설정</button>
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
                  title={descriptions[i]}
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
                  <small>{powers[i]}</small>
                </button>
              ))}
            </div>
          </section>
          <section className="kg-options" style={{ gap: 7 }}>
            <div className="kg-bar">
              <h2>서킷 선택</h2>
            </div>
            {courses.map((c, i) => (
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
                    width: 92,
                    height: 52,
                    background: '#081225cf',
                    borderRadius: 12,
                  }}
                  viewBox={diagrams[i].viewBox}
                  fill="none"
                  strokeLinecap="round"
                >
                  <path d={diagrams[i].main} stroke={c.neon} strokeWidth={15} />
                  <path d={diagrams[i].bridges} stroke="#7fffd0" strokeWidth={10} />
                </svg>
                <b>{c.name}</b>
                <small>
                  {layouts[i].lap / 1000} km · {c.theme} ·{' '}
                  {layouts[i].forks.length ? '지름길 ' + layouts[i].forks.length + '개' : '보물 가속'}
                </small>
              </button>
            ))}
            <div className="kg-bar">
              <h2>{layouts[map].lap / 1000} km</h2>
              {[1, 2].map((n) => (
                <button key={n} aria-pressed={laps === n} onClick={() => setLaps(n)}>
                  {n}바퀴
                </button>
              ))}
            </div>
            <p>
              {map > 0
                ? '터널 안에서만 36% 가속해요. 빨간 경계에서 추락하면 최대 12m 뒤에서 복귀합니다.'
                : '민트색 지름길은 뒤처진 카트일수록 진입 확률이 높아요.'}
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
            <div className="kg-podium">
              {[1, 0, 2].map((i) => {
                const c = race.sorted()[i];
                return (
                  c && (
                    <div key={i}>
                      <Avatar def={c.def} art="win" size={i === 0 ? 230 : 164} />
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
                  {i + 1}위　{c.def.name}
                </b>
                {c.shortcuts > 0 && <small style={{ color: '#76ffdf' }}>지름길 {c.shortcuts}회</small>}
                <span>{stamp(c.finish)}</span>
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
