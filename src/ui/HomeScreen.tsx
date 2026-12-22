import { CHARACTERS } from '../game/characters';
import { assetUrl } from '../game/images';
import type { DrawMode } from '../draw/stage';
import { Avatar } from './Avatar';

/** 운동회 메인 화면: 종목 선택 + 사운드 설정 */
export function HomeScreen({ onKart, onSurvival, onRun100, onPinball, onLadder, onDraw, onSettings }: { onKart: () => void; onSurvival: () => void; onRun100: () => void; onPinball: () => void; onLadder: () => void; onDraw: (mode: DrawMode) => void; onSettings: () => void }) {
  return (
    <div className="home-screen arena" style={{backgroundImage: `linear-gradient(#26000a22,#36001033 45%,#18000c88),url("${assetUrl("lobby/5.webp")}")`}}>
      <button type="button" className="btn small home-sound" onClick={onSettings}>⚙️ 사운드 설정</button>
      <header className="home-header">
        <div className="home-badge">✦　GGUHANSUNG SPORTS DAY　✦</div>
        <h1 className="title-main">꾸한성 대환장 운동회</h1>
        <p className="home-intro">종목을 고르고 함께할 멤버를 응원해 보세요!</p>
      </header>

      <div className="home-parade" aria-label="꾸한성 멤버">
        {CHARACTERS.map((c, i) => (
          <div key={c.id} className="parade-runner" style={{ animationDelay: `${(i % 5) * 0.12}s` }}>
            <Avatar def={c} size={142} art="profile" />
            <span>{c.name}</span>
          </div>
        ))}
      </div>

      <div className="home-cards">
        <button type="button" className="event-card survival" onClick={onKart}>
          <div className="ec-ribbon">NEW</div>
          <img className="cover" alt="" src={assetUrl("lobby/kart.webp")} />
          <div className="ec-title">꾸한성 카트 레이싱</div>
          <div className="ec-desc">멤버 11명의 자동 레이스<br />코너를 돌 때마다 뒤집히는 순위!</div>
          <div className="ec-go">드라이버 선택 ▶</div>
        </button>
        <button type="button" className="event-card survival" onClick={onSurvival}>
          <div className="ec-ribbon">NEW</div>
          <img className="cover" alt="" src={assetUrl("survival/crown.webp")} />
          <div className="ec-title">최후의 생존자</div>
          <div className="ec-desc">무너지는 발판 위에서<br />누가 끝까지 남을까요?</div>
          <div className="ec-go">생존전 참가 ▶</div>
        </button>
        <button type="button" className="event-card run" onClick={onRun100}>
          <div className="ec-ribbon">UPDATE</div>
          <img className="cover" alt="" src={assetUrl("lobby/0.webp")} />
          <div className="ec-title">100m 달리기</div>
          <div className="ec-desc">꾸한성 멤버와 외부 참가자<br />최대 20명이 함께 달려요.</div>
          <div className="ec-go">참가 선수 고르기 ▶</div>
        </button>
        <button type="button" className="event-card pinball" onClick={onPinball}>
          <div className="ec-ribbon">UPDATE</div>
          <img className="cover" alt="" src={assetUrl("lobby/1.webp")} />
          <div className="ec-title">핀볼 레이스</div>
          <div className="ec-desc">핀을 튕겨 내려오는<br />결승선까지 달려요.</div>
          <div className="ec-go">참가자 입력 ▶</div>
        </button>
        <button type="button" className="event-card ladder" onClick={onLadder}>
          <div className="ec-ribbon">UPDATE</div>
          <img className="cover" alt="" src={assetUrl("lobby/2.webp")} />
          <div className="ec-title">사다리타기</div>
          <div className="ec-desc">최대 12명이 함께<br />사다리를 타고 결과를 확인해요.</div>
          <div className="ec-go">사다리 만들기 ▶</div>
        </button>
        <button type="button" className="event-card lotto" onClick={() => onDraw('lotto')}>
          <img className="cover" alt="" src={assetUrl("lobby/3.webp")} />
          <div className="ec-title">꾸한성 행운볼</div>
          <div className="ec-desc">유리 추첨통에서<br />당첨 공을 뽑아요.</div>
          <div className="ec-go">공 뽑기 ▶</div>
        </button>
        <button type="button" className="event-card cannon" onClick={() => onDraw('cannon')}>
          <img className="cover" alt="" src={assetUrl("lobby/4.webp")} />
          <div className="ec-title">대포 추첨기</div>
          <div className="ec-desc">대포를 쏘아<br />당첨 공을 확인하세요.</div>
          <div className="ec-go">대포 추첨 ▶</div>
        </button>
        <a href="?chat=1" target="_blank" rel="noopener" style={{gridColumn:"auto",minHeight:0}} className="event-card anonymous-chat-card">
          <div className="anon-card-visual" aria-hidden="true"><span className="anon-speech secondary">···</span><span className="anon-speech main-speech">● ● ●</span></div>
          <div className="ec-title">랜덤 채팅</div>
          <div className="ec-desc">프로필 없이 함께 대화해요.<br />초대 링크로 입장하는 익명 채팅</div>
          <div className="ec-go">랜덤 채팅 입장 ▶</div>
        </a>
      </div>
    </div>
  );
}

