import { createPortal } from 'react-dom';
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { MAX_BALLS, MAX_NAME_LEN } from '../pinball/entries';
import { clearBalloonRemainders, clearPendingNames, collectSoopEvent, countSoopBalls, defaultRules, editSoopParticipant, emptySoopEntries, isValidSoopName, saveSoopEntries, type SoopEntries } from '../pinball/soopEntries';

interface Channel { id: string; name: string }
const validId = /^[a-z0-9_]{2,50}$/i;

export function SoopPinballPanel({ entries, setEntries, manualBalls, slot }: {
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
  const [saveStatus, setSaveStatus] = useState('');
  const [rules, setRules] = useState(defaultRules);
  const [balloonInput, setBalloonInput] = useState(String(defaultRules.balloonsPerBall));
  const [includeAds, setIncludeAds] = useState(false);
  const [adInput, setAdInput] = useState('1');
  const rows = Object.values(entries.participants).filter(row => row.count > 0);
  const collected = countSoopBalls(entries);
  const pending = Object.values(entries.donors).filter(donor => donor.pendingBalls > 0).length;
  const invalidName = rows.some(row => !isValidSoopName(row.name));

  useEffect(() => () => {
    connectionRequest.current?.abort();
    active.current.forEach(stop => stop());
    searchRequest.current?.abort();
    setEntries(clearPendingNames);
  }, [setEntries]);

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
  const adThreshold = includeAds ? Number(adInput) : 0;
  const validThreshold = Number.isSafeInteger(threshold) && threshold >= 1 &&
    (!includeAds || (Number.isSafeInteger(adThreshold) && adThreshold >= 1));

  async function start() {
    if (connectionRequest.current || active.current.length || !channels.length || !validThreshold) return;
    const request = new AbortController();
    connectionRequest.current = request;
    if (rules.balloonsPerBall !== threshold) setEntries(current => clearBalloonRemainders(current, 'star'));
    if (rules.adBalloonsPerBall !== adThreshold) setEntries(current => clearBalloonRemainders(current, 'ad'));
    const applied = { ...rules, balloonsPerBall: threshold, adBalloonsPerBall: adThreshold };
    setRules(applied);
    setSaveStatus('');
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
      stop();
      setSaveStatus('SOOP 연결 모듈을 불러오지 못했어요. 다시 시도해 주세요.');
    } finally {
      if (connectionRequest.current === request) connectionRequest.current = null;
    }
  }

  function stop() {
    connectionRequest.current?.abort();
    connectionRequest.current = null;
    active.current.forEach(disconnect => disconnect());
    active.current = [];
    setRunning(false);
    setStatuses({});
    setEntries(clearPendingNames);
  }

  function save() {
    try {
      saveSoopEntries(entries);
      setSaveStatus('이 브라우저에 저장했어요.');
    } catch {
      setSaveStatus('브라우저에 저장하지 못했어요.');
    }
  }

  function reset() {
    if (!window.confirm('수집 참가자 목록을 초기화할까요?')) return;
    setEntries(emptySoopEntries);
    try {
      saveSoopEntries(emptySoopEntries);
      setSaveStatus('수집 목록을 초기화했어요.');
    } catch {
      setSaveStatus('현재 목록을 지웠어요. 브라우저 저장에는 실패했어요.');
    }
  }

  return slot && createPortal(
    <>
      <button type="button" className="btn big pb-soop-launch" onClick={() => dialog.current?.showModal()}>
        SOOP 자동 수집{running ? ' · 수집 중' : ''}{collected > 0 ? ' · ' + collected + '개' : ''}
      </button>
      <dialog className="pb-soop" ref={dialog} aria-labelledby="pb-soop-title">
        <header className="pb-soop-row">
          <h2 id="pb-soop-title">SOOP 자동 수집</h2>
          <button type="button" className="btn small ghost" onClick={() => dialog.current?.close()}>닫기</button>
        </header>
        <p>별풍선(도전·대결 미션 포함) 또는 설정한 라이브 애드벌룬 후원 후 같은 방송에 쓴 첫 유효 채팅을 공 이름으로 등록해요. 행운볼·대포·핀볼이 수집 목록을 함께 사용합니다. 공 이름은 {MAX_NAME_LEN}자 이하로 입력하고 쉼표와 별표는 빼 주세요.</p>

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
          <legend>후원 참가</legend>
          <label>집계 방식 <select value={rules.balloonMode} onChange={event => {
            const mode = event.target.value === 'individual' ? 'individual' : 'cumulative';
            if (mode === 'individual') setEntries(clearBalloonRemainders);
            setRules({ ...rules, balloonMode: mode });
          }}>
            <option value="cumulative">사용자별 누적 후원</option>
            <option value="individual">개별 후원</option>
          </select></label>
          <label>공 1개당 별풍선 <input type="number" min={1} max={Number.MAX_SAFE_INTEGER} value={balloonInput} onChange={event => setBalloonInput(event.target.value)} /></label>
          <label>애드벌룬 포함 <input type="checkbox" checked={includeAds} onChange={event => setIncludeAds(event.target.checked)} /></label>
          {includeAds && <>
            <label>공 1개당 애드벌룬 <input type="number" min={1} max={Number.MAX_SAFE_INTEGER} value={adInput} onChange={event => setAdInput(event.target.value)} /></label>
            <small style={{gridColumn: '1 / -1'}}>별풍선과 애드벌룬은 따로 계산해요. 채팅 전에 받은 공은 같은 이름으로 함께 등록돼요.</small>
          </>}
        </fieldset>

        <div className="pb-soop-row">
          {running ? <button type="button" className="btn small" onClick={stop}>수집 종료</button>
            : <button type="button" className="btn small primary" disabled={!channels.length || !validThreshold} onClick={() => void start()}>수집 시작</button>}
          <button type="button" className="btn small ghost" disabled={invalidName} onClick={save}>목록 저장</button>
          <button type="button" className="btn small ghost" onClick={reset}>목록 초기화</button>
        </div>
        {saveStatus && <p role="status">{saveStatus}</p>}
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
