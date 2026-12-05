import { useState, type CSSProperties } from 'react';
import { randomSeed } from '../game/rng';
import { makeLadder, MAX_LADDER_ENTRIES, MIN_LADDER_ENTRIES, walkLadder } from '../ladder/ladder';

const BOARD_HEIGHT = 440;
const columnX = (column: number) => 50 + 100 * column;
const defaultName = (index: number) => `참가자 ${index + 1}`;
const emptyDraft = () => Array<string>(MAX_LADDER_ENTRIES).fill('');

export function LadderScreen({ onHome }: { onHome: () => void }) {
  const [count, setCount] = useState(4);
  const [names, setNames] = useState(emptyDraft);
  const [results, setResults] = useState(emptyDraft);
  const [rungs, setRungs] = useState<number[] | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const columns = names.slice(0, count);
  const rungY = (row: number) => (row + 1) * BOARD_HEIGHT / ((rungs?.length ?? 0) + 1);
  const path = revealed && rungs && active !== null ? walkLadder(active, rungs) : undefined;
  const trace = path && active !== null
    ? `M ${columnX(active)} 0 ${path.turns.map(turn => `V ${rungY(turn.row)} H ${columnX(turn.to)}`).join(' ')} V ${BOARD_HEIGHT}`
    : undefined;

  function edit() {
    setActive(null);
    setRevealed(false);
    setRungs(null);
  }

  return (
    <main className="ladder-screen">
      <header className="ladder-header">
        <h1>사다리타기</h1>
        <p>{revealed ? '참가자를 누르면 도착 경로를 확인할 수 있어요.'
          : rungs ? '전체 결과 공개를 누르면 가림막이 열려요.'
            : '위에는 참가자 이름, 아래에는 결과를 입력하세요.'}</p>
      </header>

      <div className="ladder-count" role="group" aria-label="사다리 칸 수">
        <button type="button" className="btn ghost" aria-label="칸 수 줄이기"
          disabled={rungs !== null || count <= MIN_LADDER_ENTRIES} onClick={() => setCount(count - 1)}>−</button>
        <output aria-live="polite">{count}칸</output>
        <button type="button" className="btn ghost" aria-label="칸 수 늘리기"
          disabled={rungs !== null || count >= MAX_LADDER_ENTRIES} onClick={() => setCount(count + 1)}>+</button>
      </div>

      <section className="ladder-round" style={{ '--ladder-columns': count } as CSSProperties} aria-label="사다리 게임">
        <div className="ladder-labels">
          {columns.map((name, index) => {
            const label = name.trim() || defaultName(index);
            if (rungs) return (
              <button type="button" className={`ladder-player${active === index ? ' selected' : ''}`} key={index}
                title={label} aria-pressed={active === index} disabled={!revealed} onClick={() => setActive(index)}>{label}</button>
            );
            return (
              <input className="ladder-player" key={index} aria-label={`${defaultName(index)} 이름`} placeholder={defaultName(index)}
                value={name} onChange={event => setNames(current => current.map((entry, i) => i === index ? event.target.value : entry))} spellCheck={false} />
            );
          })}
        </div>

        {revealed && rungs ? (
          <svg className="ladder-board" viewBox={`0 0 ${count * 100} ${BOARD_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
            {columns.map((_, index) => <path key={index} d={`M ${columnX(index)} 0 V ${BOARD_HEIGHT}`} />)}
            {rungs.map((left, row) => <path key={row} d={`M ${columnX(left)} ${rungY(row)} H ${columnX(left + 1)}`} />)}
            {trace && <path className="ladder-trace" d={trace} />}
          </svg>
        ) : (
          <div className="ladder-curtain" aria-label="사다리 가림막">
            <span>{rungs ? '공개 대기' : '입력 대기'}</span>
          </div>
        )}

        <div className="ladder-labels">
          {results.slice(0, count).map((value, index) => {
            if (!rungs) return (
              <input className="ladder-player" key={index} aria-label={`결과 ${index + 1}`} placeholder={`결과 ${index + 1}`}
                value={value} onChange={event => setResults(current => current.map((entry, i) => i === index ? event.target.value : entry))} spellCheck={false} />
            );
            const label = revealed ? value.trim() || String(index + 1) : '미공개';
            return (
              <span key={index} title={revealed ? label : undefined} className={`ladder-result${path?.end === index ? ' selected' : ''}`}>{label}</span>
            );
          })}
        </div>
        <p className="ladder-status" aria-live="polite">
          {path && active !== null
            ? `${names[active].trim() || defaultName(active)} → ${results[path.end].trim() || path.end + 1}`
            : revealed ? `전체 결과 ${count}개 공개` : ''}
        </p>
      </section>

      <footer className="ladder-footer">
        <button type="button" className="btn ghost" onClick={onHome}>← 메인</button>
        {rungs ? (
          <div>
            <button type="button" className="btn ghost" onClick={edit}>등록 수정</button>
            <button type="button" className="btn big" onClick={() => setRevealed(true)} disabled={revealed}>전체 결과 공개</button>
          </div>
        ) : (
          <button type="button" className="btn primary big" onClick={() => setRungs(makeLadder(count, randomSeed()))}>사다리 시작</button>
        )}
      </footer>
    </main>
  );
}
