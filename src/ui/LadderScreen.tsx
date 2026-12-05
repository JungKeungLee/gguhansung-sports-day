import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { randomSeed } from '../game/rng';
import { ladderLines, makeLadder, MAX_LADDER_ENTRIES, MIN_LADDER_ENTRIES, walkLadder } from '../ladder/ladder';

const BOARD_HEIGHT = 440;
const TRACE_MS = 1100;
const columnX = (column: number) => 50 + 100 * column;

interface Round {
  names: string[];
  results: string[];
  rungs: number[];
  paths: ReturnType<typeof walkLadder>[];
}

export function LadderScreen({ onHome }: { onHome: () => void }) {
  const [namesText, setNamesText] = useState('');
  const [resultsText, setResultsText] = useState('');
  const [round, setRound] = useState<Round | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [revealed, setRevealed] = useState<number[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current !== null) clearTimeout(timer.current); }, []);

  const names = ladderLines(namesText);
  const results = ladderLines(resultsText);
  const hasEntries = names.length > 0 || results.length > 0;
  const error = names.length > MAX_LADDER_ENTRIES || results.length > MAX_LADDER_ENTRIES
    ? `참가자와 결과는 각각 최대 ${MAX_LADDER_ENTRIES}개까지 등록할 수 있어요.`
    : names.length !== results.length
      ? '참가자와 결과의 개수를 맞춰 주세요.'
      : hasEntries && names.length < MIN_LADDER_ENTRIES
        ? `참가자와 결과를 각각 ${MIN_LADDER_ENTRIES}개 이상 입력해 주세요.`
        : '';

  function createRound() {
    if (error || names.length < MIN_LADDER_ENTRIES) return;
    const { rungs, resultOrder } = makeLadder(names.length, randomSeed());
    setRevealed([]);
    setActive(null);
    setRound({
      names,
      rungs,
      results: resultOrder.map(index => results[index]),
      paths: names.map((_, index) => walkLadder(index, rungs)),
    });
  }

  function finishTrace(index: number) {
    timer.current = null;
    setRevealed(current => current.includes(index) ? current : [...current, index]);
  }

  function select(index: number) {
    if (timer.current !== null) clearTimeout(timer.current);
    setActive(index);
    if (revealed.includes(index) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finishTrace(index);
    } else {
      timer.current = setTimeout(() => finishTrace(index), TRACE_MS);
    }
  }

  function revealAll() {
    if (!round) return;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    setRevealed(round.names.map((_, index) => index));
  }

  function edit() {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    setRound(null);
  }

  const rungY = (row: number) => (row + 1) * BOARD_HEIGHT / ((round?.rungs.length ?? 0) + 1);
  const path = active === null ? undefined : round?.paths[active];
  const activeRevealed = active !== null && revealed.includes(active);
  const trace = path && active !== null
    ? `M ${columnX(active)} 0 ${path.turns.map(turn => `V ${rungY(turn.row)} H ${columnX(turn.to)}`).join(' ')} V ${BOARD_HEIGHT}`
    : undefined;
  const destinations = new Set(revealed.map(index => round?.paths[index].end));

  return (
    <main className="ladder-screen">
      <header className="ladder-header">
        <h1>사다리타기</h1>
        <p>{round ? '참가자를 누르면 사다리를 따라 결과가 공개돼요.' : '참가자와 결과를 한 줄에 하나씩, 같은 개수로 입력하세요.'}</p>
      </header>

      {!round ? (
        <form className="ladder-form" onSubmit={event => { event.preventDefault(); createRound(); }}>
          <div className="ladder-inputs">
            <label>
              <span>참가자 <small>{names.length} / {MAX_LADDER_ENTRIES}</small></span>
              <textarea value={namesText} onChange={event => setNamesText(event.target.value)} spellCheck={false} placeholder={'예시\n난워니\n모야\n야뿌'} />
            </label>
            <label>
              <span>결과 <small>{results.length} / {MAX_LADDER_ENTRIES}</small></span>
              <textarea value={resultsText} onChange={event => setResultsText(event.target.value)} spellCheck={false} placeholder={'예시\n1등\n2등\n3등'} />
            </label>
          </div>
          <div className="ladder-form-actions">
            {error && <p className="ladder-error" role="alert">{error}</p>}
            <button type="submit" className="btn primary big" disabled={!!error || names.length < MIN_LADDER_ENTRIES}>사다리 만들기</button>
          </div>
        </form>
      ) : (
        <section className="ladder-round" style={{ '--ladder-columns': round.names.length, '--trace-time': TRACE_MS + 'ms' } as CSSProperties} aria-label="사다리 게임">
          <div className="ladder-labels">
            {round.names.map((name, index) => (
              <button type="button" className={`ladder-player${active === index ? ' selected' : ''}`} key={index}
                title={name} aria-pressed={active === index} disabled={active !== null && !activeRevealed}
                onClick={() => select(index)}>{name}</button>
            ))}
          </div>
          <svg className="ladder-board" viewBox={`0 0 ${round.names.length * 100} ${BOARD_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
            {round.names.map((_, index) => <path key={index} d={`M ${columnX(index)} 0 V ${BOARD_HEIGHT}`} />)}
            {round.rungs.map((left, row) => <path key={row} d={`M ${columnX(left)} ${rungY(row)} H ${columnX(left + 1)}`} />)}
            {trace && <path key={active} className={`ladder-trace${activeRevealed ? ' revealed' : ''}`} pathLength={1} d={trace} />}
          </svg>
          <div className="ladder-labels">
            {round.results.map((result, index) => (
              <span key={index} title={destinations.has(index) ? result : undefined}
                className={`ladder-result${activeRevealed && path?.end === index ? ' selected' : ''}`}>
                {destinations.has(index) ? result : '미공개'}
              </span>
            ))}
          </div>
          <p className="ladder-status" aria-live="polite">
            {activeRevealed && path && active !== null
              ? `${round.names[active]} → ${round.results[path.end]}`
              : `결과 공개 ${revealed.length} / ${round.names.length}`}
          </p>
        </section>
      )}

      <footer className="ladder-footer">
        <button type="button" className="btn ghost" onClick={onHome}>← 메인</button>
        {round && <div>
          <button type="button" className="btn ghost" onClick={edit}>등록 수정</button>
          <button type="button" className="btn big" onClick={revealAll} disabled={revealed.length === round.names.length}>전체 결과 공개</button>
        </div>}
      </footer>
    </main>
  );
}
