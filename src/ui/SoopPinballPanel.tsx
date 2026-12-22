import { createPortal } from 'react-dom';
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { MAX_BALLS, MAX_NAME_LEN } from '../pinball/entries';
import { clearBalloonRemainders, clearPendingNames, collectSoopEvent, countSoopBalls, defaultRules, editSoopParticipant, emptySoopEntries, type SoopEntries } from '../pinball/soopEntries';

interface Channel { id: string; name: string }
const validId = /^[a-z0-9_]{2,50}$/i;

export function SoopPinballPanel({ saveFailed, readOnly = false, locked = false, entries, setEntries, manualBalls, slot }: {
  saveFailed: boolean;
  readOnly?: boolean;
  locked?: boolean;
  slot: HTMLElement | null;
  entries: SoopEntries;
  setEntries: Dispatch<SetStateAction<SoopEntries>>;
  manualBalls: number;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const connectionRequest = useRef<AbortController | null>(null);
  const active = useRef<(() => void)[]>([]);
  const searchRequest = useRef<AbortController | null>(null);
  const manual = useRef(manualBalls);
  manual.current = manualBalls;
  const [running, setRunning] = useState(false);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [keyword, setKeyword] = useState('');
  const [results, setResults] = useState<Channel[]>([]);
  const [searchStatus, setSearchStatus] = useState('');
  const [connectionError, setConnectionError] = useState('');
  const [rules, setRules] = useState(entries.rules ?? defaultRules);
  const [balloonInput, setBalloonInput] = useState(String(rules.balloonsPerBall));
  const rows = Object.values(entries.participants).filter(row => row.count > 0);
  const collected = countSoopBalls(entries);
  const pending = Object.values(entries.donors).filter(donor => donor.pendingBalls > 0).length;


  useEffect(() => () => {
    connectionRequest.current?.abort();
    active.current.forEach(stop => stop());
    searchRequest.current?.abort();
  }, []);

  async function search() {
    searchRequest.current?.abort();
    const request = new AbortController();
    searchRequest.current = request;
    setResults([]);
    setSearchStatus('검색 중…');
    try {
      const response = await fetch('/api/soop?search=' + encodeURIComponent(keyword.trim()), { signal: request.signal });
      if (!response.ok) throw new Error('Search failed');
      const data: Channel[] = await response.json();
      if (request.signal.aborted) return;
      setResults(data);
      setSearchStatus(data.length ? '' : '검색 결과가 없어요.');
    } catch {
      if (!request.signal.aborted) setSearchStatus('SOOP 검색에 실패했어요. 직접 ID를 추가할 수 있어요.');
    }
  }

  function addChannel(channel: Channel) {
    setChannels(current => current.some(item => item.id === channel.id)
      ? current.map(item => item.id === channel.id ? channel : item)
      : [...current, channel]);
  }

  const threshold = Number(balloonInput);
  const validThreshold = Number.isSafeInteger(threshold) && threshold >= 1;

  async function start() {
    if (connectionRequest.current || active.current.length || !channels.length || !validThreshold) return;
    const request = new AbortController();
    connectionRequest.current = request;
    if (rules.balloonsPerBall !== threshold) setEntries(clearBalloonRemainders);
    const applied = { ...rules, balloonsPerBall: threshold };
    setRules(applied);
    setConnectionError('');
    setRunning(true);
    try {
      const { startSoopConnection } = await import('../pinball/soopConnection');
      if (request.signal.aborted) return;
      active.current = channels.map(({ id }) => startSoopConnection(id,
        event => {
          const manualCount = manual.current;
          setEntries(current => collectSoopEvent(current, event, applied, manualCount));
        },
        status => setStatuses(current => ({ ...current, [id]: status }))));
    } catch {
      if (request.signal.aborted) return;
      stop(false);
      setConnectionError('SOOP 연결 모듈을 불러오지 못했어요. 다시 시도해 주세요.');
    } finally {
      if (connectionRequest.current === request) connectionRequest.current = null;
    }
  }

  function stop(cancelPending = true) {
    connectionRequest.current?.abort();
    connectionRequest.current = null;
    active.current.forEach(disconnect => disconnect());
    active.current = [];
    setRunning(false);
    setStatuses({});
    if (cancelPending) setEntries(clearPendingNames);
  }

  function reset() {
    if (!window.confirm('수집한 공과 대기 중인 후원을 모두 지울까요? 직접 입력한 명단은 유지돼요.')) return;
    setEntries(emptySoopEntries);
    setConnectionError('');
  }

  // 저장할 수 없는 탭(다른 탭이 명단 사용·변경 중)에서는 수집을 이어가지 않음 → 저장 안 된 후원 누적 방지
  useEffect(() => { if (locked && running) stop(false); }, [locked, running]); // eslint-disable-line react-hooks/exhaustive-deps

  return slot && createPortal(
    <>
      <button type="button" className="btn big pb-soop-launch" onClick={() => dialog.current?.showModal()}>
        SOOP 자동 수집{running ? ' · 수집 중' : ''}{collected > 0 ? ' · ' + collected + '개' : ''}{pending > 0 ? ' · 대기 ' + pending + '건' : ''}
      </button>
      <dialog className="pb-soop" ref={dialog} aria-labelledby="pb-soop-title">
        <header className="pb-soop-row">
          <h2 id="pb-soop-title">SOOP 자동 수집</h2>
          <button type="button" className="btn small ghost" onClick={() => dialog.current?.close()}>닫기</button>
        </header>
        <p>후원 후 첫 유효 채팅이 공 이름이 됩니다({MAX_NAME_LEN}자 이내, 쉼표·별표 제외). 핀볼·행운볼·대포 공용 명단입니다.</p>

        <fieldset disabled={running}>
          <legend>수집 대상 방송</legend>
          <form className="pb-soop-row" onSubmit={event => { event.preventDefault(); if (keyword.trim()) void search(); }}>
            <input aria-label="SOOP 닉네임 또는 ID" placeholder="SOOP 닉네임 또는 ID" maxLength={50} value={keyword}
              onChange={event => setKeyword(event.target.value)} />
            <button className="btn small" disabled={!keyword.trim()}>검색</button>
            <button type="button" className="btn small ghost" disabled={!validId.test(keyword.trim())}
              onClick={() => { const id = keyword.trim().toLowerCase(); addChannel({ id, name: id }); }}>ID 추가</button>
          </form>
          {!!results.length && <ul className="pb-soop-list">
            {results.map(channel => <li key={channel.id}>
              <span>{channel.name} ({channel.id})</span>
              <button type="button" className="btn small ghost" onClick={() => addChannel(channel)}>추가</button>
            </li>)}
          </ul>}
          {searchStatus && <p role="status">{searchStatus}</p>}
        </fieldset>

        {!!channels.length && <ul className="pb-soop-list" aria-label="수집 대상 상태">
          {channels.map(({ id, name }) => <li key={id}>
            <span>{name}{name !== id && ' (' + id + ')'}</span>
            <span role="status">{statuses[id] ?? '수집 중지'}</span>
            <button type="button" className="btn small ghost" disabled={running} onClick={() => setChannels(current => current.filter(channel => channel.id !== id))}>제거</button>
          </li>)}
        </ul>}

        <fieldset disabled={running} className="pb-soop-settings">
          <legend>별풍선 · 애드벌룬 참가</legend>
          <label>집계 방식 <select value={rules.balloonMode} onChange={event => {
            const mode = event.target.value === 'individual' ? 'individual' : 'cumulative';
            if (mode === 'individual') setEntries(clearBalloonRemainders);
            setRules({ ...rules, balloonMode: mode });
          }}>
            <option value="cumulative">사용자별 누적 후원</option>
            <option value="individual">개별 후원</option>
          </select></label>
          <label>공 1개당 후원 수량 <input type="number" min={1} max={Number.MAX_SAFE_INTEGER} value={balloonInput} onChange={event => setBalloonInput(event.target.value)} /></label>
          <small style={{ gridColumn: "1 / -1" }}>별풍선과 애드벌룬은 1개씩 똑같이 계산해요. {rules.balloonMode === "cumulative" ? "같은 방송에서 같은 사람이 보낸 두 후원을 합산해요." : "후원 건마다 계산하고 남은 수량은 합산하지 않아요."}</small>
        </fieldset>

        <div className="pb-soop-row">
          {running ? <button type="button" className="btn small" onClick={() => stop()}>수집 종료</button>
            : <button type="button" className="btn small primary" disabled={!channels.length || !validThreshold} onClick={() => void start()}>수집 시작</button>}

          <button type="button" className="btn small ghost" onClick={reset}>목록 초기화</button>
        </div>
        <p role="status">{saveFailed ? '브라우저 저장 실패 · 명단을 따로 복사하세요.' : readOnly ? '다른 탭에서 명단을 사용 중이에요 · 그 탭을 닫으면 이어서 진행할 수 있어요.' : connectionError || '이 브라우저에 자동 저장 · 재접속 후 같은 방송에서 수집을 시작하세요.'}</p>
        {pending > 0 && <p role="status">공 이름 입력 대기 {pending}건 · 수집을 종료하면 대기 중인 건은 취소돼요.</p>}

        <div className="pb-soop-summary">
          <b>수집 참가자 {rows.length}명 · 공 {collected}개</b>
          <span>수동 포함 {manualBalls + collected} / {MAX_BALLS.toLocaleString('ko-KR')}개</span>
        </div>
        {entries.overflow && <p className="pb-soop-warning">공 {MAX_BALLS.toLocaleString('ko-KR')}개 한도에 도달해 초과분은 추가되지 않았어요.</p>}
        <ul className="pb-soop-list">
          {rows.map(row => <li key={row.id}>
            <input aria-label={row.userId + ' 참가자 닉네임'} value={row.name} maxLength={MAX_NAME_LEN} onChange={event => {
              const name = event.target.value;
              setEntries(current => editSoopParticipant(current, row.id, { name }));
            }} />
            <small>{row.userId}</small>
            <input type="number" min={1} max={Math.max(row.count, MAX_BALLS - manualBalls - collected + row.count)}
              aria-label={row.userId + ' 참가 공 개수'} defaultValue={row.count} key={row.count}
              onBlur={event => {
                const count = Number(event.target.value);
                if (!Number.isInteger(count) || count < 1 || count > Math.max(row.count, MAX_BALLS - manualBalls - collected + row.count)) {
                  event.target.value = String(row.count);
                  return;
                }
                const manualCount = manual.current;
                setEntries(current => {
                  const latest = current.participants[row.id];
                  if (!latest) return current;
                  const available = MAX_BALLS - manualCount - countSoopBalls(current) + latest.count;
                  return count <= Math.max(latest.count, available)
                    ? editSoopParticipant(current, row.id, { count }) : current;
                });
              }}
              onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
            <button type="button" className="btn small ghost" onClick={() => setEntries(current => editSoopParticipant(current, row.id, { count: 0 }))}>삭제</button>
          </li>)}
        </ul>
      </dialog>
    </>,
    slot,
  );
}
