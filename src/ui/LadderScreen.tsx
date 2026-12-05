import { useState, type CSSProperties } from 'react';
import { randomSeed } from '../game/rng';
import { ladderLines, makeLadder, MAX_LADDER_ENTRIES, MIN_LADDER_ENTRIES, walkLadder } from '../ladder/ladder';

const BOARD_HEIGHT = 440;
const columnX = (column: number) => 50 + 100 * column;
const defaultName = (index: number) => `참가자 ${index + 1}`;

interface Round {
  names: string[];
  results: string[];
  rungs: number[];
  paths: ReturnType<typeof walkLadder>[];
}

export function LadderScreen({ onHome }: { onHome: () => void }) {
  const [count, setCount] = useState(4);
  const [namesText, setNamesText] = useState('');
  const [resultsText, setResultsText] = useState('');
  const [round, setRound] = useState<Round | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);

  const names = ladderLines(namesText);
  const results = ladderLines(resultsText);
  const error = names.length > count || results.length > count
    ? `참가자와 결과는 선택한 칸 수인 ${count}개까지 입력할 수 있어요.`
    : '';

  function createRound() {
    if (error) return;
    const { rungs, resultOrder } = makeLadder(count, randomSeed());
    setRevealed(false);
    setActive(null);
    setRound({
      names: Array.from({ length: count }, (_, index) => names[index] ?? ''),
      rungs,
      results: resultOrder.map(index => results[index] ?? String(index + 1)),
      paths: resultOrder.map((_, index) => walkLadder(index, rungs)),
    });
  }

  function editName(index: number, name: string) {
    setRound(current => current && { ...current, names: current.names.map((entry, i) => i === index ? name : entry) });
  }

  function edit() {
    if (!round) return;
    // Keep the column order when the player moves back to the setup form.
    const lastNamed = round.names.reduce((last, name, index) => name.trim() ? index : last, -1);
    setNamesText(round.names.slice(0, lastNamed + 1).map((name, index) => name.trim() || defaultName(index)).join('\n'));
    setRound(null);
  }

  const rungY = (row: number) => (row + 1) * BOARD_HEIGHT / ((round?.rungs.length ?? 0) + 1);
  const path = revealed && active !== null ? round?.paths[active] : undefined;
  const trace = path && active !== null
    ? `M ${columnX(active)} 0 ${path.turns.map(turn => `V ${rungY(turn.row)} H ${columnX(turn.to)}`).join(' ')} V ${BOARD_HEIGHT}`
    : undefined;

  return (
    <main className="ladder-screen">
      <header className="ladder-header">
        <h1>사다리타기</h1>
        <p>{round
          ? revealed ? '참가자를 누르면 도착 경로를 확인할 수 있어요.' : '참가자 이름을 입력한 뒤 전체 결과를 공개하세요.'
          : '칸 수를 고르고, 참가자 이름과 결과를 한 줄에 하나씩 입력하세요.'}</p>
      </header>

      {!round ? (
        <form className="ladder-form" onSubmit={event => { event.preventDefault(); createRound(); }}>
          <label className="ladder-count">
            사다리 칸 수
            <select value={count} onChange={event => setCount(Number(event.target.value))}>
              {Array.from({ length: MAX_LADDER_ENTRIES - MIN_LADDER_ENTRIES + 1 }, (_, index) => MIN_LADDER_ENTRIES + index)
                .map(size => <option key={size} value={size}>{size}개</option>)}
            </select>
          </label>
          <div className="ladder-inputs">
            <label>
              <span>참가자 <small>{names.length} / {count}</small></span>
              <textarea value={namesText} onChange={event => setNamesText(event.target.value)} spellCheck={false} placeholder={'사다리 화면에서도 입력할 수 있어요.\n난워니\n모야'} />
            </label>
            <label>
              <span>결과 <small>{results.length} / {count}</small></span>
              <textarea value={resultsText} onChange={event => setResultsText(event.target.value)} spellCheck={false} placeholder={`빈 칸은 1~${count}번으로 채워요.\n당첨\n꽝`} />
            </label>
          </div>
          <div className="ladder-form-actions">
            {error && <p className="ladder-error" role="alert">{error}</p>}
            <button type="submit" className="btn primary big" disabled={!!error}>사다리 만들기</button>
          </div>
        </form>
      ) : (
        <section className="ladder-round" style={{ '--ladder-columns': round.names.length } as CSSProperties} aria-label="사다리 게임">
          <div className="ladder-labels">
            {round.names.map((name, index) => {
              const label = name.trim() || defaultName(index);
              return revealed ? (
                <button type="button" className={`ladder-player${active === index ? ' selected' : ''}`} key={index}
                  title={label} aria-pressed={active === index} onClick={() => setActive(index)}>{label}</button>
              ) : (
                <input className="ladder-player" key={index} aria-label={`${defaultName(index)} 이름`}
                  placeholder={defaultName(index)} value={name} onChange={event => editName(index, event.target.value)} spellCheck={false} />
              );
            })}
          </div>
          {revealed ? (
            <svg className="ladder-board" viewBox={`0 0 ${round.names.length * 100} ${BOARD_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
              {round.names.map((_, index) => <path key={index} d={`M ${columnX(index)} 0 V ${BOARD_HEIGHT}`} />)}
              {round.rungs.map((left, row) => <path key={row} d={`M ${columnX(left)} ${rungY(row)} H ${columnX(left + 1)}`} />)}
              {trace && <path className="ladder-trace" d={trace} />}
            </svg>
          ) : (
            <div className="ladder-curtain" aria-label="사다리 가림막">
              <span>공개 대기</span>
            </div>
          )}
          <div className="ladder-labels">
            {round.results.map((result, index) => (
              <span key={index} title={revealed ? result : undefined} className={`ladder-result${path?.end === index ? ' selected' : ''}`}>
                {revealed ? result : '미공개'}
              </span>
            ))}
          </div>
          <p className="ladder-status" aria-live="polite">
            {path && active !== null
              ? `${round.names[active].trim() || defaultName(active)} → ${round.results[path.end]}`
              : revealed ? `전체 결과 ${round.names.length}개 공개` : ''}
          </p>
        </section>
      )}

      <footer className="ladder-footer">
        <button type="button" className="btn ghost" onClick={onHome}>← 메인</button>
        {round && <div>
          <button type="button" className="btn ghost" onClick={edit}>등록 수정</button>
          <button type="button" className="btn big" onClick={() => setRevealed(true)} disabled={revealed}>전체 결과 공개</button>
        </div>}
      </footer>
    </main>
  );
}
