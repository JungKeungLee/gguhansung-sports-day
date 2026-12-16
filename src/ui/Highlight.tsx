import { CHAR_BY_ID } from '../game/characters';
import { useState, useEffect, useMemo } from 'react';
import { sampleFinish, type Frame } from '../game/highlight';
import type { Race } from '../game/sim/race';
import type { ResultRow } from '../game/types';
import { assetUrl, imageUrl } from '../game/images';
import { formatTime } from '../game/result';
import { Avatar } from './Avatar';
import './highlight.css';
import { bakeStride } from '../scenes/stride';

function GuestStride({ row, frame }: { row: ResultRow; frame: number }) {
  const [sheet, setSheet] = useState('');
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const canvas = bakeStride(row.id, img);
      if (canvas) setSheet(canvas.toDataURL());
    };
    img.src = imageUrl(row.id, 'run')!;
    return () => {
      img.onload = null;
    };
  }, [row.id]);
  return sheet ? (
    <div
      style={{
        backgroundImage: 'url(' + sheet + ')',
        backgroundSize: '400% 300%',
        backgroundPosition: ((frame % 4) * 100) / 3 + '% ' + Math.floor(frame / 4) * 50 + '%',
      }}
    />
  ) : (
    <Avatar def={CHAR_BY_ID[row.id]} size={154} />
  );
}

export function Highlight({
  race,
  frames,
  rows,
  auto,
  onClose,
}: {
  race: Race;
  frames: Frame[];
  rows: ResultRow[];
  auto: boolean;
  onClose: () => void;
}) {
  const first = frames[0].time,
    last = frames[frames.length - 1].time;
  const duration = Math.min(4800, Math.max(1800, Math.round((last - first) * 3000)));
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);

  const [manual, setManual] = useState(!auto);
  const done = elapsed >= duration;
  useEffect(() => {
    if (paused || done) return;
    let id = 0,
      previous = performance.now();
    const tick = (now: number) => {
      const dt = now - previous;
      previous = now;
      setElapsed((t) => Math.min(duration, t + dt));
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [paused, done, duration]);
  useEffect(() => {
    if (!done || manual) return;
    const id = setTimeout(onClose, 1550);
    return () => clearTimeout(id);
  }, [done, manual, onClose]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  const progress = elapsed / duration;
  const time = first + (last - first) * progress;
  const gap = rows[1].timeMs - rows[0].timeMs;
  const winners = useMemo(() => rows.filter((r) => r.rank === 1), [rows]);
  const sign = race.reversed ? -1 : 1;
  const [reduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const zoom = reduced
    ? 1
    : 1 + 0.56 * Math.max(0, (progress - 0.62) / 0.38) ** 2;
  const pair = useMemo(() => rows.slice(0, 2).sort((a, b) =>
    race.runners[a.index].lane - race.runners[b.index].lane), [rows, race]);
  const distances = pair.map(r => sampleFinish(frames,time,r.index));
  const farthest = Math.max(...distances);
  const span = Math.min(12*zoom, 68/Math.max(1,farthest));
  return (
    <section className="finish-clip" role="dialog" aria-label="결승 하이라이트">
      <header>
        <b>▶ REPLAY</b>
        <h1>마지막 5m</h1>
        <span>{race.reversed ? '◀ 반전 세계 · 0m' : race.finishLine + 'm ▶'}</span>
        <time>{time.toFixed(3)}초</time>
      </header>
      <div className="clip-field">
        {pair.map((r, i) => {
          const distance = distances[i];
          const x = 50 + sign * (29 - distance * span);
          const frame = Math.floor((race.finishLine - distance) * 3) % 8;
          return (
            <div className="clip-lane" key={r.index}>
              <strong style={sign > 0 ? { left: 24 } : { right: 24 }}>
                L{race.runners[r.index].lane + 1}　{r.name}
              </strong>
              {[0, 1, 2, 3, 4, 5].map((m) => (
                <i key={m} style={{ left: 50 + sign * (29 - m * span) + '%' }}>
                  {!i && m*span<60 && <span>{m ? m + 'm' : 'FINISH'}</span>}
                </i>
              ))}
              <div
                className="clip-runner"
                style={{
                  left: x + '%',
                  transform: 'translate(-50%,-50%) scale(' + sign * zoom + ',' + zoom + ')',
                }}
              >
                {r.id.startsWith('guest') ? (
                  <GuestStride row={r} frame={frame} />
                ) : (
                  <div
                    style={{
                      backgroundImage: 'url(' + assetUrl('strides/' + r.id + '.webp') + ')',
                      backgroundPositionX: (frame * 100) / 7 + '%',
                    }}
                  />
                )}
              </div>
              <small style={sign > 0 ? { right: 20 } : { left: 20 }}>
                {distance < 1e-8 ? '통과' : Math.max(0.001, distance).toFixed(3) + 'm 남음'}
              </small>
            </div>
          );
        })}
      </div>
      <div className="clip-summary">
        {done ? (
          <>
            {winners.slice(0, 2).map((w) => (
              <Avatar
                key={w.index}
                def={CHAR_BY_ID[w.id]}
                size={winners.length > 1 ? 144 : 196}
                pose="victory"
                art="win"
              />
            ))}
            <strong>
              {gap === 0 ? '공동 우승' : '우승'}　{winners.map((w) => w.name).join(' · ')}
            </strong>
            <b>{formatTime(rows[0].timeMs)}초</b>
            <span>{gap === 0 ? '동일 기록' : '2위와 ' + formatTime(gap) + '초 차이'}</span>
          </>
        ) : (
          <span>실제 위치 기록으로 재구성한 상위 두 선수의 결승 장면</span>
        )}
      </div>
      <footer>
        <button
          className="btn ghost"
          onClick={() => {
            setManual(true);
            if (done) {
              setElapsed(0);
              setPaused(false);
            } else setPaused(!paused);
          }}
        >
          {done ? '다시 재생' : paused ? '재생' : '일시정지'}
        </button>
        <input
          aria-label="하이라이트 재생 위치"
          type="range"
          min={0}
          max={duration}
          step={1}
          value={elapsed}
          onChange={(e) => {
            setManual(true);
            setElapsed(Number(e.target.value));
            setPaused(true);
          }}
        />
        <button className="btn primary" autoFocus onClick={onClose}>
          {auto ? '결승 판독' : '시상식으로'} →
        </button>
      </footer>
    </section>
  );
}
