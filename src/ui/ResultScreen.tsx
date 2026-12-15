import { Highlight } from './Highlight';
import { highlights } from '../game/highlight';
import { useCallback, useMemo, useState } from 'react';
import { CHAR_BY_ID } from '../game/characters';
import { buildResults, formatCopyText, formatTime } from '../game/result';
import type { Race } from '../game/sim/race';
import { Avatar } from './Avatar';
import { playBgm } from './sound';
import { FinishReview } from './FinishReview';
import type { FinishPhoto } from '../game/finish';
import { assetUrl } from '../game/images';
import './ceremony.css';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 클립보드 API 실패 시 대체 방식
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function ResultScreen({ race, photo, onReplay, onMenu, onHome }: { race: Race; photo: FinishPhoto|null; onReplay: () => void; onMenu: () => void; onHome: () => void }) {
  const rows = useMemo(() => buildResults(race), [race]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [review,setReview] = useState<'auto'|'again'|null>('auto');
  const frames=highlights.get(race);
  const [clip,setClip]=useState<'auto'|'again'|null>(()=>
    frames && rows[1].timeMs-rows[0].timeMs<=250 && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : null);
  const closeClip=useCallback(()=>setClip(null),[]);
  const closeReview = useCallback(()=>{playBgm('victory');setReview(null);},[]);

  const podium = rows.filter(r=>r.rank<=3);
  const order = podium.length===3 && podium[0].rank!==podium[1].rank
    ? [podium[1],podium[0],podium[2]] : podium;
  const slot = Math.min(440, 1640/order.length);

  const onCopy = async () => {
    const ok = await copyText(formatCopyText(rows, race.reversed ? 0 : race.finishLine, race.reversed));
    setMsg(ok
      ? { ok: true, text: '✅ 순위를 복사했어요! 카카오톡·디스코드에 붙여넣기 하세요.' }
      : { ok: false, text: '❌ 복사에 실패했어요. 브라우저 클립보드 권한을 확인해주세요.' });
    setTimeout(() => setMsg(null), 3000);
  };

  if (clip && frames) return <Highlight race={race} rows={rows} frames={frames} auto={clip==='auto'} onClose={closeClip}/>;
  if (review) return <FinishReview photo={photo} race={race} rows={rows} replay={review==='again'} onClose={closeReview}/>;
  return (
    <div className="result-screen stage-mode">
      {frames && <button className="review-again show-clip" onClick={()=>setClip('again')}>▶ 하이라이트 다시 보기</button>}
      {photo && <button className="review-again" onClick={()=>setReview('again')}>결승 사진 다시 보기</button>}
      <div className="ceremony gala" style={{backgroundImage:'url('+assetUrl('ceremony/arena.webp')+')'}}>
        <div className="gala-info">{race.reversed?'반전 세계':race.finishLine+'m 달리기'}　·　{rows.length}명 참가</div>
        <h1>꾸한성 운동회 <b>시상식</b></h1>
        <div className="awards">
          {order.map(r=>{
            const tie=podium.filter(x=>x.rank===r.rank).length>1;
            const size=Math.floor(Math.min(slot*.89,[0,295,245,225][r.rank]));
            return <div className={'award place'+r.rank} key={r.index} style={{width:slot-8,animationDelay:(3-r.rank)*.48+'s'}}>
              {r.rank===1 && <span className="laurel">♛</span>}
              <Avatar def={CHAR_BY_ID[r.id]} size={size} pose="victory" art="win"/>
              <div className="plinth">
                <b>{['','🏆','🥈','🥉'][r.rank]} {tie?'공동 ':''}{r.rank}위</b>
                <strong title={r.name} style={{fontSize:Math.min(36,(slot-32)/Math.max(1,Array.from(r.name).length))}}>{r.name}</strong>
                <small>{formatTime(r.timeMs)}초</small>
              </div>
            </div>;
          })}
        </div>
        <div className="gala-rain" aria-hidden="true">{Array.from({length:55},(_,i)=>
          <i key={i} style={{left:(i*37%100)+'%',animationDelay:(1+(i*7%17)*.1)+'s',background:['#fff1ab','#ef5259','#67cfff','#ffbe35'][i%4]}}/>)}</div>
      </div>

      <div className="result-bottom">
        <div className="race-results"><table className="result-table">
          <thead>
            <tr><th>순위</th><th>캐릭터</th><th>완주 시간</th><th>스킬 사용</th><th>필살기</th><th>장애물 피격</th><th>회피</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const tie = rows.filter((x) => x.rank === r.rank).length > 1;
              return (
                <tr key={r.index} className={`rank${r.rank}`}>
                  <td className="t-rank">{r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : ''} {r.rank}등{tie && <small> (공동)</small>}</td>
                  <td className="t-name"><span className="dot" style={{ background: CHAR_BY_ID[r.id].color }} />{CHAR_BY_ID[r.id].portrait && <Avatar def={CHAR_BY_ID[r.id]} size={22} />}{r.name}</td>
                  <td className="t-time">{formatTime(r.timeMs)}초</td>
                  <td>{r.stats.skillUses}회</td>
                  <td>{r.stats.ultUsed ? `💥 ${r.stats.ultTime!.toFixed(1)}s` : '—'}</td>
                  <td>{r.stats.obstacleHits}회</td>
                  <td>{r.stats.dodges}회</td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
        <div className="result-side">
          <button className="btn primary big" onClick={onCopy}>📋 순위 복사</button>
          <button className="btn big" onClick={onReplay}>🔁 다시 하기</button>
          <button className="btn ghost big" onClick={onMenu}>👥 멤버 다시 선택</button>
          <button className="btn ghost big" onClick={onHome}>🏠 메인 화면</button>
        </div>
      </div>
      {msg && <div className={`copy-msg ${msg.ok ? 'ok' : 'fail'}`}>{msg.text}</div>}
      <div className="seed">경기 시드 #{race.seed}</div>
    </div>
  );
}
