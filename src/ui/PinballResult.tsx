import { PinballBadge } from './PinballBadge';
import './rerollTimer.css';
import { clockText, durationSeconds, secondsLeft } from '../pinball/timer';
import { initAudio, sfx } from './sound';
import { assetUrl } from '../game/images';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type BallRecord, type WinMode, WIN_MODE_LABEL, rankBalls } from '../pinball/entries';
import { ballNo, copyToClipboard, fmtOrder, formatPinballCopy } from '../pinball/result';
import { type MapId, mapInfo } from '../pinball/maps';

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const MEDAL = ['🥇', '🥈', '🥉'];

const delayKey = 'pinball-reroll-seconds';

function RerollTimer({ deadline, onChange }: {
  deadline: number | null;
  onChange: (deadline: number | null) => void;
}) {
  const [input, setInput] = useState(() => {
    try { return sessionStorage.getItem(delayKey) || '30'; } catch { return '30'; }
  });
  const [left, setLeft] = useState(0);
  const seconds = durationSeconds(input);
  useEffect(() => {
    if (!deadline) return;
    let timer: number;
    let finished = false;
    function update() {
      if (finished || !deadline) return;
      window.clearTimeout(timer);
      const now = Date.now();
      const remaining = secondsLeft(deadline, now);
      setLeft(remaining);
      if (!remaining) {
        finished = true;
        onChange(0);
        sfx.winner();
        return;
      }
      timer = window.setTimeout(update, deadline - now - (remaining - 1) * 1000);
    }
    update();
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [deadline, onChange]);

  if (deadline === 0) return <section className="pbr-timer closed" role="status">
    <strong>리롤 마감</strong><small>대기 시간이 끝나 우승자가 확정됐어요.</small>
  </section>;
  if (deadline) return <section className={`pbr-timer ${left <= 5 ? 'urgent' : ''}`}>
    <header>리롤 요청 대기<button onClick={() => {
      if (Date.now() < deadline) onChange(null);
    }}>타이머 취소</button></header>
    <strong role="timer">{clockText(left)}</strong>
    <progress value={left} max={seconds} aria-label="남은 시간" />
    <small>0초가 되면 우승자가 확정돼요.</small>
  </section>;
  return <form className="pbr-timer" onSubmit={event => {
    event.preventDefault();
    if (!seconds) return;
    initAudio();
    try { sessionStorage.setItem(delayKey, String(seconds)); } catch { /* Storage is optional. */ }
    setLeft(seconds);
    onChange(Date.now() + seconds * 1000);
  }}>
    <header>리롤 대기 시간<label><input aria-label="리롤 대기 시간(초)" type="number"
      min={1} max={5999} step={1} value={input} onChange={event => setInput(event.target.value)} />초</label></header>
    <div>{[10,30,60].map(value => <button type="button" key={value} onClick={() => setInput(String(value))}>{value}초</button>)}
      <button type="submit" disabled={!seconds}>시작</button>
    </div>
    <small>{seconds ? '시간이 끝나면 우승자가 확정돼요.' : '1~5999초 사이의 정수를 입력해 주세요.'}</small>
  </form>;
}

/** 핀볼 경기 결과: 우승 공, 1~3등 시상대, 전체 순위(스크롤), 결과 복사, 다시 하기·참가자 재설정·메인 */
export function PinballResult({ onReroll, onUndo, records, mode, mapId, onReplay, onSetup, onHome }: {
  onReroll: (id: string) => void; onUndo: (() => void) | null;
  records: BallRecord[]; mode: WinMode; mapId: MapId; onReplay: () => void; onSetup: () => void; onHome: () => void;
}) {
  // null = no timer, positive = absolute deadline, zero = final.
  const [deadline, setDeadline] = useState<number | null>(null);
  const canChange = () => deadline === null || Date.now() < deadline;
  const ranking = useMemo(() => rankBalls(records, mode), [records, mode]);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const pageSize = 50;
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? ranking.rows.filter(r => r.label.toLowerCase().includes(q) || ballNo(r).toLowerCase().includes(q)) : ranking.rows;
  }, [ranking, query]);
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  const copyTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(copyTimer.current), []);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const podium = ranking.rows.slice(0, Math.min(3, ranking.rows.length)); // 2개면 3등 없음
  const order = [1, 0, 2].filter((i) => i < podium.length);               // 2등 왼쪽, 1등 가운데, 3등 오른쪽

  const onCopy = async () => {
    const ok = await copyToClipboard(formatPinballCopy(ranking, mode, records.length));
    setMsg(ok ? { ok: true, text: '✅ 전체 순위를 복사했어요!' } : { ok: false, text: '❌ 복사에 실패했어요. 클립보드 권한을 확인해주세요.' });
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setMsg(null), 2500);
  };

  return (
    <div className="pbr-screen">
      <div className="pbr-stage" style={{backgroundImage: `url("${assetUrl('ceremony/arena.webp')}")`}}>
      <div className="pbr-sparks" aria-hidden="true">{Array.from({length: 40}, (_, i) =>
        <i key={i} style={{left: (i * 37 % 100) + '%', animationDelay: -(i % 13) * .18 + 's', animationDuration: (2.4 + i % 5 * .28) + 's'}} />
      )}</div>
      <header className="pbr-head">
        <div className="pbr-title">핀볼 레이스　✦　시상식</div>
        <h1>{ranking.winner ? ballNo(ranking.winner) : '—'} {deadline === 0 ? '우승 확정!' : deadline ? '리롤 대기 중' : '우승!'}</h1>
        <div className="pbr-sub">
          {mapInfo(mapId).icon} 맵 <b>{mapInfo(mapId).name}</b> · {mode === 'first' ? '🥇' : '🐢'} 우승 방식 <b>{WIN_MODE_LABEL[mode]}</b> · 참가 공 <b>{records.length}개</b>
        </div>
      </header>


        <section className="pbr-podium">
          {order.map((i) => {
            const r = podium[i];
            return (
              <div key={r.id} className={`pbr-spot p${i + 1}`}>
                <div className="pbr-ball" style={{ backgroundColor: hex(r.color) }}>{r.badge!==undefined?<PinballBadge index={r.badge} size={76}/>:Array.from(r.name)[0]}</div>
                <div className="pbr-name">{r.name}</div>
                <div className="pbr-time">{r.ordinal}번 공 · {fmtOrder(r.finishOrder!)}</div>
                <div className="pbr-block">{MEDAL[r.rank - 1] ?? ''} {r.rank}등</div>
              </div>
            );
          })}
        </section>

        {ranking.winner && records.length > 1 && <RerollTimer deadline={deadline} onChange={setDeadline} />}
      </div>
      <div className="pbr-body">
        <section className="pbr-list">
          {ranking.rows.length > pageSize && (
            <div className="pbr-search">
              <input type="search" aria-label="결과에서 공 찾기" placeholder="닉네임 또는 공 이름 검색" value={query}
                onChange={event => { setQuery(event.target.value); setPage(0); }} />
              <span>{matches.length}개</span>
              {pages > 1 && <>
                <button disabled={!page} onClick={() => setPage(page - 1)}>이전</button>
                {page + 1} / {pages}
                <button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>다음</button>
              </>}
            </div>
          )}
          <div className="pbr-table-wrap" key={page + ':' + query}>
          <table className="result-table pbr-table">
            <thead><tr><th>순위</th><th>닉네임</th><th>공 번호</th><th>도착 순서</th></tr></thead>
            <tbody>
              {matches.slice(page * pageSize, (page + 1) * pageSize).map((r) => (
                <tr key={r.id} className={`rank${r.rank}`}>
                  <td className="t-rank">{MEDAL[r.rank - 1] ?? ''} {r.rank}등</td>
                  <td className="t-name">{r.badge!==undefined?<PinballBadge index={r.badge} size={24}/>:<span className="dot" style={{ background: hex(r.color) }} />} {r.name}</td>
                  <td>{r.ordinal}번</td>
                  <td>{fmtOrder(r.finishOrder!)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </section>
      <footer className="pbr-btns" style={{gap:10}}>
        <div style={{display:'flex',gap:8}}>
          <button className="btn primary" style={{flex:1}} disabled={deadline === 0 || !ranking.winner || records.length <= 1}
            onClick={() => canChange() && ranking.winner && onReroll(ranking.winner.id)}>
            {deadline === 0 ? '리롤 마감 · 우승 확정' : records.length > 1 ? '우승 공 1개 차감 · 리롤' : '남은 공 1개'}
          </button>
          {onUndo && deadline !== 0 && <button className="btn" onClick={() => canChange() && onUndo()}>리롤 되돌리기</button>}
        </div>
        <button className="btn primary big" onClick={onCopy}>📋 전체 순위 복사</button>
        <button className="btn big" onClick={onReplay}>🔁 다시 하기</button>
        <button className="btn ghost big" onClick={onSetup}>✏️ 참가자 재설정</button>
        <button className="btn ghost big" onClick={onHome}>🏠 메인 화면</button>
      </footer>
      </div>
      {msg && <div className={`copy-msg ${msg.ok ? 'ok' : 'fail'}`}>{msg.text}</div>}
    </div>
  );
}
