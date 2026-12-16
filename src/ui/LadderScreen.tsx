import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { randomSeed } from '../game/rng';
import { changeLadder, makeLadder, makeTwistLadder, type LadderTwist, MAX_LADDER_ENTRIES, MIN_LADDER_ENTRIES, walkLadder } from '../ladder/ladder';

const BOARD_WIDTH = 1200;
const BOARD_HEIGHT = 440;
const BOARD_EDGE = 28;
const TRACE_MS = 950;
const TWIST_TRACE_MS = 950;
const CURTAIN_MS = 650;
const defaultName = (index: number) => `참가자 ${index + 1}`;
const emptyDraft = () => Array<string>(MAX_LADDER_ENTRIES).fill('');
const twistLabels: Record<LadderTwist, string> = {
  add: '반전! 가로줄이 추가됐어요.',
  remove: '반전! 가로줄이 사라졌어요.',
  straight: '반전! 남은 사다리가 직선으로 바뀌었어요.',
  redirect: '반전! 가로줄이 옆으로 이동했어요.',
};

export function LadderScreen({ onHome }: { onHome: () => void }) {
  const [count, setCount] = useState(4);
  const [names, setNames] = useState(emptyDraft);
  const [results, setResults] = useState(emptyDraft);
  const [rungs, setRungs] = useState<(number | null)[] | null>(null);
  const [twistMode, setTwistMode] = useState(false);
  const [twist, setTwist] = useState<LadderTwist | null>(null);
  const [segment, setSegment] = useState<'whole' | 'upper' | 'lower'>('whole');
  const [curtain, setCurtain] = useState<'closed' | 'lifting' | 'open'>('closed');
  const [visited, setVisited] = useState<number[]>([]);
  const [moving, setMoving] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const summary = useRef<HTMLDialogElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current !== null) clearTimeout(timer.current); }, []);

  const columns = names.slice(0, count);
  const completed = twistMode && visited.length === count;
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
    setActive(index);
    setSegment('whole');
    const next = visited.includes(index) ? visited : [...visited, index];
    const finish = () => {
      timer.current = null;
      setMoving(false);
      setVisited(next);
      if (curtain === 'closed' && next.length === count) openCurtain();
    };
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (twistMode && rungs) {
      setTwist(null);
      const { kind, rungs: changed } = changeLadder(rungs, midpoint, count, index, randomSeed(), visited);
      const apply = () => {
        setTwist(kind);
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
        }, TWIST_TRACE_MS);
      }, TWIST_TRACE_MS);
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
    setVisited([]);
    setTwist(null);
    setSegment('whole');
    setMoving(false);
    setCurtain('closed');
    setRungs(null);
  }

  return (
    <main className="ladder-screen">
      <button type="button" className="btn ghost ladder-twist-button" disabled={rungs !== null}
        aria-pressed={twistMode} onClick={() => setTwistMode(!twistMode)}>{twistMode ? '반전 모드' : '반전'}</button>
      <header className="ladder-header">
        <h1>사다리타기</h1>
        <p>{!rungs ? '위에는 참가자 이름, 아래에는 결과를 입력한 뒤 사다리를 시작하세요.'
          : twistMode ? '참가자를 한 명씩 눌러 주세요. 도착한 칸은 확정돼요.'
            : revealed ? '참가자를 누르면 도착 경로를 다시 볼 수 있어요.'
              : '참가자를 차례로 눌러 이동하거나, 전체 결과를 바로 공개할 수 있어요.'}</p>
      </header>

      <div className="ladder-count" role="group" aria-label="사다리 칸 수">
        <button type="button" className="btn ghost" aria-label="칸 수 줄이기"
          disabled={rungs !== null || count <= MIN_LADDER_ENTRIES} onClick={() => setCount(count - 1)}>−</button>
        <output aria-live="polite">{count}칸</output>
        <button type="button" className="btn ghost" aria-label="칸 수 늘리기"
          disabled={rungs !== null || count >= MAX_LADDER_ENTRIES} onClick={() => setCount(count + 1)}>+</button>
      </div>

      <section className="ladder-round" style={{ '--ladder-columns': count, '--ladder-trace-time': (segment === 'whole' ? TRACE_MS : TWIST_TRACE_MS) + 'ms', '--ladder-curtain-time': CURTAIN_MS + 'ms' } as CSSProperties} aria-label="사다리 게임">
        <div className="ladder-labels">
          {columns.map((name, index) => {
            const label = name.trim() || defaultName(index);
            if (rungs) return (
              <button type="button" className={`ladder-player${active === index ? ' selected' : ''}${visited.includes(index) ? ' visited' : ''}`} key={index}
                title={label} aria-pressed={active === index} disabled={moving || curtain === 'lifting' || (twistMode && visited.includes(index))} onClick={() => selectPlayer(index)}>{label}</button>
            );
            return (
              <input className="ladder-player" key={index} aria-label={`${defaultName(index)} 이름`} placeholder={defaultName(index)}
                value={name} onChange={event => setNames(current => current.map((entry, i) => i === index ? event.target.value : entry))} spellCheck={false} />
            );
          })}
        </div>

        <div className="ladder-board-wrap">
          <svg className="ladder-board" viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
            {columns.map((_, index) => <path key={index} d={`M ${columnX(index)} 0 V ${BOARD_HEIGHT}`} />)}
            {curtain !== 'closed' && rungs?.map((left, row) => left !== null && <path key={row} d={`M ${columnX(left)} ${rungY(row)} H ${columnX(left + 1)}`} />)}
            {active !== null && segment === 'whole' && path && (
              <path className={`ladder-trace${moving ? ' moving' : ''}`} key={active} pathLength={1}
                d={tracePath(active, 0, BOARD_HEIGHT, path.turns)} />
            )}
            {active !== null && upper && (
              <path className={`ladder-trace${segment === 'upper' ? ' moving' : ''}`} pathLength={1}
                d={tracePath(active, 0, middleY, upper.turns)} />
            )}
            {upper && lower && (
              <path className="ladder-trace moving" pathLength={1}
                d={tracePath(upper.end, middleY, BOARD_HEIGHT, lower.turns)} />
            )}
          </svg>
          {!revealed && (
            <div className={`ladder-curtain${curtain === 'lifting' ? ' lifting' : ''}`} aria-label="사다리 가림막">
              <span>{rungs ? '공개 대기' : '입력 대기'}</span>
            </div>
          )}
        </div>

        <div className="ladder-labels">
          {results.slice(0, count).map((value, index) => {
            if (!rungs) return (
              <input className="ladder-player" key={index} aria-label={`결과 ${index + 1}`} placeholder={`결과 ${index + 1}`}
                value={value} onChange={event => setResults(current => current.map((entry, i) => i === index ? event.target.value : entry))} spellCheck={false} />
            );
            const label = revealed ? resultLabel(index) : '미공개';
            return (
              <span key={index} title={revealed ? label : undefined} className={`ladder-result${occupied.has(index) ? ' occupied' : ''}${revealed && !moving && path?.end === index ? ' selected' : ''}`}>{label}{occupied.has(index) && <span className="ladder-occupied-mark" aria-label="도착 완료"> ✓</span>}</span>
            );
          })}
        </div>
        <p className="ladder-status" aria-live="polite">
          {twist && moving
            ? twistLabels[twist]
            : revealed
            ? path && active !== null && !moving
              ? `${names[active].trim() || defaultName(active)} → ${resultLabel(path.end)}`
              : twistMode ? '참가자를 한 명씩 선택하세요.' : `전체 결과 ${count}개 공개`
            : rungs ? `이동 완료 ${visited.length} / ${count}` : ''}
        </p>
      </section>

      <footer className="ladder-footer">
        <button type="button" className="btn ghost" onClick={onHome}>← 메인</button>
        {rungs ? (
          <div>
            <button type="button" className="btn ghost" onClick={edit}>등록 수정</button>
            {completed && <button type="button" className="btn big" onClick={() => summary.current?.showModal()}>결과 다시 보기</button>}
            {!twistMode && <button type="button" className="btn big" onClick={openCurtain} disabled={curtain !== 'closed'}>전체 결과 공개</button>}
          </div>
        ) : (
          <button type="button" className="btn primary big" onClick={start}>사다리 시작</button>
        )}
      </footer>

      {completed && rungs && (
        <dialog className="ladder-summary" ref={summary} aria-labelledby="ladder-summary-title">
          <header>
            <h2 id="ladder-summary-title">반전 모드 최종 결과</h2>
            <button type="button" className="btn ghost" onClick={() => summary.current?.close()}>사다리 보기</button>
          </header>
          <table>
            <thead><tr><th scope="col">참가자</th><th scope="col">도착 결과</th></tr></thead>
            <tbody>
              {columns.map((name, index) => (
                <tr key={index}>
                  <th scope="row">{name.trim() || defaultName(index)}</th>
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
