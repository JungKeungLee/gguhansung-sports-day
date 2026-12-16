import { CHARACTERS } from '../game/characters';
import { GATE_IMAGES, assetUrl } from '../game/images';
import type { DrawMode } from '../draw/stage';
import { Avatar } from './Avatar';

/** 운동회 메인 화면: 종목 선택 + 사운드 설정 */
export function HomeScreen({ onRun100, onPinball, onLadder, onDraw, onSettings }: { onRun100: () => void; onPinball: () => void; onLadder: () => void; onDraw: (mode: DrawMode) => void; onSettings: () => void }) {
  return (
    <div className="home-screen">
      <button type="button" className="btn small home-sound" onClick={onSettings}>⚙️ 사운드 설정</button>
      <header className="home-header">
        <div className="home-badge">🏅 꾸한성 체육대회 🏅</div>
        <h1 className="title-main">꾸한성 대환장 운동회</h1>
        <p className="home-intro">꾸한성 멤버와 함께하는 예측불가 운동회! 종목을 고르고 응원만 하세요 📣</p>
      </header>

      <div className="home-parade" aria-hidden="true">
        {CHARACTERS.map((c, i) => (
          <div key={c.id} className="parade-runner" style={{ animationDelay: `${(i % 5) * 0.12}s` }}>
            <Avatar def={c} size={104} />
          </div>
        ))}
      </div>

      <div className="home-cards">
        <button type="button" className="event-card run" onClick={onRun100}>
          <div className="ec-ribbon">UPDATE</div>
          <div className="ec-visual" aria-hidden="true"><img className="ec-art" src={assetUrl(GATE_IMAGES.finish)} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} /></div>
          <div className="ec-title">🏃 100m 달리기</div>
          <div className="ec-desc">꾸한성 멤버와 외부 참가자<br />최대 20명이 함께 달려요.</div>
          <div className="ec-go">참가 선수 고르기 ▶</div>
        </button>
        <button type="button" className="event-card pinball" onClick={onPinball}>
          <div className="ec-ribbon">UPDATE</div>
          <div className="ec-visual" aria-hidden="true"><div className="ec-ball">🎱</div></div>
          <div className="ec-title">🎱 핀볼 레이스</div>
          <div className="ec-desc">핀을 튕겨 내려오는<br />닉네임 공의 레이스!</div>
          <div className="ec-go">참가자 입력 ▶</div>
        </button>
        <button type="button" className="event-card ladder" onClick={onLadder}>
          <div className="ec-visual" aria-hidden="true"><div className="ec-ladder" aria-hidden="true" /></div>
          <div className="ec-title">사다리타기</div>
          <div className="ec-desc">최대 12명이 함께<br />사다리를 타고 결과를 확인해요.</div>
          <div className="ec-go">사다리 만들기 ▶</div>
        </button>
        <button type="button" className="event-card lotto" onClick={() => onDraw('lotto')}>
          <div className="ec-visual" aria-hidden="true"><div className="ec-draw-art" aria-hidden="true"><i>01</i><i>07</i><i>10</i></div></div>
          <div className="ec-title">꾸한성 행운볼</div>
          <div className="ec-desc">유리 추첨통에서<br />당첨 공을 뽑아요.</div>
          <div className="ec-go">공 뽑기 ▶</div>
        </button>
        <button type="button" className="event-card cannon" onClick={() => onDraw('cannon')}>
          <div className="ec-visual" aria-hidden="true"><div className="ec-cannon-art" aria-hidden="true"><i /><i /></div></div>
          <div className="ec-title">대포 추첨기</div>
          <div className="ec-desc">대포를 쏘아<br />당첨 공을 확인하세요.</div>
          <div className="ec-go">대포 추첨 ▶</div>
        </button>
      </div>
    </div>
  );
}
