import { CHARACTERS } from '../game/characters';
import { assetUrl, imageUrl, isFlipped } from '../game/images';
import { sfx } from './sound';
import './ladder.css';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { randomSeed } from '../game/rng';
import { changeLadder, makeLadder, makeTwistLadder, type LadderTwist, MAX_LADDER_ENTRIES, MIN_LADDER_ENTRIES, walkLadder } from '../ladder/ladder';

const colors = ['#ff858b','#69e9ff','#ffda56','#83ffa1','#bd9fff','#ff9c5a','#ff92de','#7baaff','#c7ff61','#44efcb','#ffeabf','#ed78ff'];
const BOARD_WIDTH = 1200;
const BOARD_HEIGHT = 440;
const BOARD_EDGE = 28;
const TRACE_MS = 3200;
const TWIST_TRACE_MS = 1900;
const DUEL_SEGMENT_MS = 4000;
const CURTAIN_MS = 650;
const defaultName = (index: number) => `참가자 ${index + 1}`;
const emptyDraft = () => Array<string>(MAX_LADDER_ENTRIES).fill('');
const twistLabels: Record<LadderTwist, string> = {
  add: '반전! 가로줄이 추가됐어요.',
  remove: '반전! 가로줄이 사라졌어요.',
  straight: '반전! 남은 사다리가 직선으로 바뀌었어요.',
  redirect: '반전! 가로줄이 옆으로 이동했어요.',
};

type Runner = (typeof CHARACTERS)[number];

function pickRunner(pool: Runner[], previous: Runner | null) {
  if (!pool.length) pool.push(...CHARACTERS);
  const candidates = pool.length > 1 ? pool.filter(member => member !== previous) : pool;
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  pool.splice(pool.indexOf(chosen), 1);
  return chosen;
}

const demos = [
  { label: '가로줄 추가', before: '', after: 'M16 47H50', route: 'V47H16V78', end: 16 },
  { label: '가로줄 삭제', before: 'M16 47H50', after: '', route: 'V63H84V78', end: 84 },
  { label: '가로줄 이동', before: 'M16 47H50', after: 'M50 47H84', route: 'V47H84V63H50V78', end: 50 },
  { label: '직선 전환', before: 'M16 47H50 M50 63H84', after: '', route: 'V78', end: 50 },
];

function ModePreview({ wild }: { wild: boolean }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!wild) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const id = window.setInterval(() => {
      if (!motion.matches && !document.hidden) setStep(i => (i+1) % demos.length);
    }, 3000);
    return () => window.clearInterval(id);
  }, [wild]);
  const demo = demos[step];
  return <span className="ld-example" aria-hidden="true">
    <svg key={step} className="ld-mini" viewBox="0 0 100 86">
      <path d="M16 8V78 M50 8V78 M84 8V78 M16 28H50" />
      {(!wild || step !== 3) && <path d="M50 63H84"/>}
      {wild && demo.before && <path className="ld-before" d={demo.before}/>}
      {wild && demo.after && <path className="ld-switch" d={demo.after} />}
      <path className="ld-route" pathLength="140" d={'M16 8V28H50' + (wild ? demo.route : 'V63H84V78')} />
      <circle cx="16" cy="8" r="6" fill="#fff3b8"/>
      <circle cx={wild ? demo.end : 84} cy="78" r="6" fill="#ffbb49"/>
    </svg>
    {wild && <b>{demo.label}</b>}
  </span>;
}

// Draw the trail and its numbered marker from the same distance on every frame.
function RouteMotion({ route, player, runner, duration }: { runner: Runner; route: string; player: number; duration: number }) {
  const sprite = useRef<SVGGElement>(null);
  const size = runner.id === 'yuntami' ? 134 : runner.id === 'manjo' ? 94 : 84;
  const trail = useRef<SVGPathElement>(null);
  const marker = useRef<SVGGElement>(null);
  useEffect(() => {
    const line = trail.current!;
    const head = marker.current!;
    const body = sprite.current!;
    const flip = isFlipped(runner.id, 'run') ? -1 : 1;
    let direction = player % 2 ? -1 : 1;
    let lastX = line.getPointAtLength(0).x;
    const length = line.getTotalLength();
    const start = performance.now();
    let frame: number;
    function update(now: number) {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      const point = line.getPointAtLength(t * length);
      if (point.x !== lastX) direction = Math.sign(point.x - lastX);
      lastX = point.x;
      const stride = (now - start) / 35;
      const lift = Math.abs(Math.sin(stride)) * 6;
      const y = Math.max(46 - point.y, Math.min(-14, BOARD_HEIGHT - 42 - point.y)) - lift;
      const x = Math.max(44 - point.x, Math.min(0, BOARD_WIDTH - 44 - point.x));
      body.setAttribute('transform', `translate(${x} ${y}) scale(${flip * direction} 1) rotate(${3 * Math.sin(stride)})`);
      line.style.strokeDashoffset = String(1 - t);
      head.setAttribute('transform', `translate(${point.x} ${point.y})`);
      head.style.visibility = 'visible';
      if (t < 1) frame = requestAnimationFrame(update);
    }
    update(start);
    return () => cancelAnimationFrame(frame);
  }, [route, duration, runner, player]);
  return <svg className="ld-motion" viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
    <path ref={trail} className="ld-live-line" d={route} pathLength={1} strokeDasharray="1" strokeDashoffset="1" />
    <g ref={marker} visibility="hidden">
      <g ref={sprite}>
        <image href={imageUrl(runner.id, 'run')!} x={-size/2} y={-size/2} width={size} height={size}
          preserveAspectRatio="xMidYMid meet" />
      </g>
      <circle r="6" fill="#fff" stroke="#ffac26" strokeWidth="3" />
      <g transform={`translate(${player < 6 ? 40 : -40} 7)`}>
        <circle r="16" fill="#321127" stroke="#fff6ab" strokeWidth="3" />
        <text textAnchor="middle" y="6" fill="white" fontSize="18" fontWeight="900">{player+1}</text>
      </g>
    </g>
  </svg>;
}

export function LadderScreen({ onHome }: { onHome: () => void }) {
  const runnerPool = useRef<Runner[]>([]);
  const [runner, setRunner] = useState<Runner | null>(null);
  const [count, setCount] = useState(4);
  const [names, setNames] = useState(emptyDraft);
  const [results, setResults] = useState(emptyDraft);
  const [rungs, setRungs] = useState<(number | null)[] | null>(null);
  const [twistMode, setTwistMode] = useState(false);
  const [showMotion, setShowMotion] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const twistDuration = count === 2 ? DUEL_SEGMENT_MS : TWIST_TRACE_MS;
  const [twist, setTwist] = useState<LadderTwist | null>(null);
  const [previous, setPrevious] = useState<(number | null)[]>([]);
  const [segment, setSegment] = useState<'whole' | 'upper' | 'lower'>('whole');
  const [curtain, setCurtain] = useState<'closed' | 'lifting' | 'open'>('closed');
  const [visited, setVisited] = useState<number[]>([]);
  const [moving, setMoving] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const summary = useRef<HTMLDialogElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current !== null) clearTimeout(timer.current); }, []);

  const columns = names.slice(0, count);
  const [history, setHistory] = useState<Record<number, ReturnType<typeof walkLadder>>>({});
  const completed = curtain === 'open' && (!twistMode || visited.length === count);
  useEffect(() => {
    if (completed) summary.current?.showModal();
  }, [completed]);

  const resultLabel = (index: number) => results[index].trim() || String(index + 1);
  const revealed = curtain === 'open';
  const columnX = (column: number) => BOARD_WIDTH * (column + 0.5) / count;
  const rungY = (row: number) => BOARD_EDGE + (row + 1) * (BOARD_HEIGHT - 2 * BOARD_EDGE) / ((rungs?.length ?? 0) + 1);
  const midpoint = Math.ceil((rungs?.length ?? 0) / 2);
  const middleY = (rungY(midpoint - 1) + rungY(midpoint)) / 2;
  const paths = useMemo(() => rungs
    ? Array.from({length: count}, (_, i) => walkLadder(i,rungs)) : [], [count,rungs]);
  const occupied = new Set(twistMode && rungs ? visited.map(index => paths[index].end) : []);
  const path = rungs && active !== null ? paths[active] : undefined;
  const upper = rungs && active !== null && segment !== 'whole' ? walkLadder(active, rungs, 0, midpoint) : undefined;
  const lower = rungs && upper && segment === 'lower' ? walkLadder(upper.end, rungs, midpoint) : undefined;

  function tracePath(start: number, startY: number, endY: number, turns: { row: number; to: number }[]) {
    return `M ${columnX(start)} ${startY} ${turns.map(turn => `V ${rungY(turn.row)} H ${columnX(turn.to)}`).join(' ')} V ${endY}`;
  }

  const motionPath = active === null || !moving || !path ? null :
    upper && lower ? tracePath(upper.end, middleY, BOARD_HEIGHT, lower.turns) :
    upper ? tracePath(active, 0, middleY, upper.turns) :
    tracePath(active, 0, BOARD_HEIGHT, path.turns);

  function revealAll() {
    if (!rungs || moving) return;
    if (!twistMode) {
      setVisited(columns.map((_, i) => i));
      openCurtain();
      return;
    }
    // Apply a real twist per remaining player, in input order, locking earlier finishes.
    let layout = rungs;
    const settled = [...visited];
    const saved = {...history};
    for (let i = 0; i < count; i++) {
      if (settled.includes(i)) continue;
      layout = changeLadder(layout, midpoint, count, i, randomSeed(), settled).rungs;
      saved[i] = walkLadder(i, layout);
      settled.push(i);
    }
    setHistory(saved);
    setVisited(settled);
    setRungs(layout);
    setTwist(null);
    setActive(null);
    sfx.finish();
  }

  function savedLine(index: number) {
    const route = history[index] ?? paths[index];
    let from = index;
    // Offset opposite directions so both colors remain visible on shared rungs.
    const steps = route.turns.map(({row, to}) => {
      const y = rungY(row) + (to > from ? -1.8 : 1.8);
      from = to;
      return `V ${y} H ${columnX(to)}`;
    });
    return `M ${columnX(index)} 0 ${steps.join(' ')} V ${BOARD_HEIGHT}`;
  }

  function cancelTimer() {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }

  function openCurtain() {
    cancelTimer();
    setMoving(false);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCurtain('open');
      return;
    }
    setCurtain('lifting');
    timer.current = setTimeout(() => {
      timer.current = null;
      setCurtain('open');
    }, CURTAIN_MS);
  }

  function selectPlayer(index: number) {
    if (moving || curtain === 'lifting' || (twistMode && visited.includes(index))) return;
    if (showMotion) setRunner(pickRunner(runnerPool.current, runner));
    setActive(index);
    setSegment('whole');
    const next = visited.includes(index) ? visited : [...visited, index];
    const finish = () => {
      timer.current = null;
      setMoving(false);
      setVisited(next);
      sfx.finish();
      if (curtain === 'closed' && next.length === count) openCurtain();
    };
    const reduced = !showMotion;
    if (twistMode && rungs) {
      setTwist(null);
      const { kind, rungs: changed } = changeLadder(rungs, midpoint, count, index, randomSeed(), visited);
      const apply = () => {
        setHistory(old => ({...old, [index]: walkLadder(index, changed)}));
        setPrevious(rungs);
        setTwist(kind);
        sfx.skill();
        setRungs(changed);
      };
      if (reduced) {
        apply();
        finish();
        return;
      }
      setMoving(true);
      setSegment('upper');
      timer.current = setTimeout(() => {
        apply();
        setSegment('lower');
        timer.current = setTimeout(() => {
          setSegment('whole');
          finish();
        }, twistDuration);
      }, twistDuration);
      return;
    }
    if (reduced) {
      finish();
      return;
    }
    setMoving(true);
    timer.current = setTimeout(finish, TRACE_MS);
  }

  function start() {
    const seed = randomSeed();
    setRungs(twistMode ? makeTwistLadder(count, seed) : makeLadder(count, seed));
    if (twistMode) openCurtain();
  }

  function edit() {
    cancelTimer();
    setActive(null);
    setHistory({});
    setVisited([]);
    setTwist(null);
    setSegment('whole');
    setMoving(false);
    setCurtain('closed');
    setRungs(null);
  }

  return (
    <main className="ladder-screen ld-stage" style={{backgroundImage: `linear-gradient(#22000a66,#17030ac9),url("${assetUrl('lobby/5.webp')}")`}}>
      <header className="ladder-header">
        <h1>{rungs ? twistMode ? '대환장 사다리' : '일반 사다리' : '사다리타기'}</h1>
        {twist && moving ? <p className="ld-burst">{twistLabels[twist]}</p> : <p>{!rungs ? '모드를 고르고 위에는 이름, 아래에는 결과를 입력하세요.'
          : twistMode ? '한 명씩 선택하세요. 먼저 도착한 사람의 결과는 바뀌지 않아요.'
            : revealed ? '참가자를 누르면 이동 경로를 다시 볼 수 있어요.'
              : '참가자를 차례로 누르거나 전체 결과를 바로 공개하세요.'}</p>}
      </header>

      {!rungs && <div className="ld-modes" role="group" aria-label="게임 모드">
        {[false,true].map(wild => <button type="button" key={String(wild)} aria-pressed={twistMode === wild}
          className={wild ? 'ld-wild' : ''} onClick={() => setTwistMode(wild)}>
          <ModePreview wild={wild}/>
          <span><strong>{wild ? '대환장 사다리' : '일반 사다리'}</strong>
            {wild && <em>추천</em>}
            <small>{wild ? '내려가는 도중 가로줄이 바뀌어요!' : '처음 정해진 길을 따라가요.'}</small>
          </span>
          <i aria-hidden="true">{twistMode === wild ? '✓' : ''}</i>
        </button>)}
      </div>}

      <div className="ladder-count" role="group" aria-label="참가 인원">
        <button type="button" className="btn ghost" aria-label="칸 수 줄이기"
          disabled={rungs !== null || count <= MIN_LADDER_ENTRIES} onClick={() => setCount(count - 1)}>−</button>
        <output aria-live="polite">{count}명</output>
        <button type="button" className="btn ghost" aria-label="칸 수 늘리기"
          disabled={rungs !== null || count >= MAX_LADDER_ENTRIES} onClick={() => setCount(count + 1)}>+</button>
      </div>

      <section className="ladder-round" style={{ '--ladder-columns': count, '--ladder-curtain-time': CURTAIN_MS + 'ms' } as CSSProperties} aria-label="사다리 게임">
        <div className="ladder-labels">
          {columns.map((name, index) => {
            const label = name.trim() || defaultName(index);
            if (rungs) return (
              <button type="button" style={{borderTopColor:colors[index]}} className={`ladder-player${active === index ? ' selected' : ''}${visited.includes(index) ? ' visited' : ''}`} key={index}
                title={label} aria-pressed={active === index} disabled={moving || curtain === 'lifting' || (twistMode && visited.includes(index))} onClick={() => selectPlayer(index)}>{label}</button>
            );
            return (
              <input autoComplete="off" className="ladder-player" key={index} aria-label={`${defaultName(index)} 이름`} placeholder={defaultName(index)}
                value={name} onChange={event => setNames(current => current.map((entry, i) => i === index ? event.target.value : entry))} spellCheck={false} />
            );
          })}
        </div>

        <div className="ladder-board-wrap">
          <svg className="ladder-board" viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
            {columns.map((_, index) => <path key={index} d={`M ${columnX(index)} 0 V ${BOARD_HEIGHT}`} />)}
            {curtain !== 'closed' && rungs?.map((left, row) => left !== null && <path key={row} d={`M ${columnX(left)} ${rungY(row)} H ${columnX(left + 1)}`} />)}
            {twist && moving && previous.map((old, row) => {
              const next = rungs?.[row];
              if (old === next) return null;
              const line = (col: number) => `M ${columnX(col)} ${rungY(row)} H ${columnX(col+1)}`;
              return <g key={row}>
                {old !== null && <path className="ld-removed" d={line(old)}/>}
                {next != null && <path className="ld-added" d={line(next)}/>}
              </g>;
            })}
            {active !== null && upper && lower && (
              <path className="ladder-trace" d={tracePath(active, 0, middleY, upper.turns)} />
            )}
          </svg>
          {!revealed && (
            <div style={{backgroundImage: `url("${assetUrl('ladder/velvet.webp')}")`}} className={`ladder-curtain${curtain === 'lifting' ? ' lifting' : ''}`} aria-label="사다리 가림막">
              {!moving && !visited.length && <span>{rungs ? '모두 도착하면 커튼이 열려요' : twistMode ? '가로줄 추가 · 삭제 · 이동 · 직선 전환' : '이름과 결과를 입력해 주세요'}</span>}
            </div>
          )}
          {visited.length > 0 && <svg aria-hidden="true" className="ld-history" viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`} preserveAspectRatio="none">
            {visited.map(index => <path key={index} d={savedLine(index)} stroke={colors[index]}
              opacity={moving ? 0.22 : 1} />)}
          </svg>}
          {motionPath && active !== null && runner && <RouteMotion key={segment} route={motionPath} player={active} runner={runner}
            duration={segment === 'whole' ? TRACE_MS : twistDuration} />}

        </div>

        <div className="ladder-labels">
          {results.slice(0, count).map((value, index) => {
            if (!rungs) return (
              <input autoComplete="off" className="ladder-player" key={index} aria-label={`결과 ${index + 1}`} placeholder={`결과 ${index + 1}`}
                value={value} onChange={event => setResults(current => current.map((entry, i) => i === index ? event.target.value : entry))} spellCheck={false} />
            );
            const label = revealed ? resultLabel(index) : '미공개';
            const owner = visited.find(i => (history[i] ?? paths[i]).end === index);
            return (
              <span style={owner === undefined ? undefined : {borderBottomColor:colors[owner]}} key={index} title={revealed ? label : undefined} className={`ladder-result${occupied.has(index) ? ' occupied' : ''}${revealed && !moving && path?.end === index ? ' selected' : ''}`}>{revealed && owner !== undefined && <b style={{color:colors[owner]}}>{names[owner].trim() || defaultName(owner)}</b>}{label}{occupied.has(index) && <span className="ladder-occupied-mark" aria-label="도착 완료"> ✓</span>}</span>
            );
          })}
        </div>
        <p className="ladder-status" aria-live="polite">
          {moving && active !== null && runner && <b style={{color:'#ffde80'}}>{active+1}번 · {runner.name} 달리는 중　</b>}
          {twist && moving
            ? '초록색은 새로 생긴 길, 붉은 점선은 사라진 길이에요.'
            : moving ? '' : revealed
            ? path && active !== null && !moving
              ? `${names[active].trim() || defaultName(active)} → ${resultLabel(path.end)}`
              : completed && twistMode ? '모든 참가자가 도착했어요. 전체 결과를 다시 볼 수 있어요.' : twistMode ? '참가자를 한 명씩 선택하세요.' : `전체 결과 ${count}개 공개`
            : rungs ? `이동 완료 ${visited.length} / ${count}` : '빈칸은 참가자 번호와 결과 번호로 채워져요.'}
        </p>
      </section>

      <footer className="ladder-footer">
        <div>
          <button type="button" className="btn ghost" onClick={onHome}>← 메인</button>
          <button type="button" className="btn ghost" aria-pressed={showMotion} disabled={moving}
            onClick={() => setShowMotion(value => !value)}>경로 애니메이션 {showMotion ? '켜짐' : '꺼짐'}</button>
        </div>
        {rungs ? (
          <div>
            <button type="button" className="btn ghost" onClick={edit}>등록 수정</button>
            {completed && <button type="button" className="btn big" onClick={() => summary.current?.showModal()}>전체 결과 다시 보기</button>}
            {!completed && <button type="button" className="btn primary big" onClick={revealAll} disabled={moving || curtain === 'lifting'}>전체 결과 공개</button>}
          </div>
        ) : (
          <button type="button" className="btn primary big" onClick={start}>{twistMode ? '대환장 사다리 시작' : '일반 사다리 시작'} ▶</button>
        )}
      </footer>

      {completed && rungs && (
        <dialog className="ladder-summary" ref={summary} aria-labelledby="ladder-summary-title">
          <header>
            <h2 id="ladder-summary-title">{twistMode ? '대환장' : '일반'} 사다리 전체 결과</h2>
            <button type="button" className="btn ghost" onClick={() => summary.current?.close()}>사다리 보기</button>
          </header>
          <table>
            <thead><tr><th scope="col">참가자</th><th scope="col">도착 결과</th></tr></thead>
            <tbody>
              {columns.map((name, index) => (
                <tr key={index}>
                  <th scope="row"><i style={{background: colors[index]}}/>{name.trim() || defaultName(index)}</th>
                  <td>{resultLabel(paths[index].end)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </dialog>
      )}
    </main>
  );
}
