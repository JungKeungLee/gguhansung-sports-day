import { icons } from './pickups';
import { memo, useEffect, useState } from 'react';
import { kartSound, type KartSoundSettings } from './audio';
import { powers, type Race } from './race';

type Car = Race['cars'][number];

// 아이템 아이콘: 획득 직후 6초 동안 강조 표시
export function itemIcon(reward: string) {
  for (const [name, icon] of Object.entries(icons)) if (reward.startsWith(name)) return icon;
  if (reward.startsWith('잉크탄')) return '🦑';
  if (reward.startsWith('보호막')) return '🛡️';
  if (reward.startsWith('황금')) return '💰';
  if (reward.startsWith('부스터')) return '🔥';
  return '';
}
const SKILL_ICONS = ['🥤', '🌙', '🌊', '🐾', '🎯', '♟️', '⚡', '🎩', '📡', '🎲', '🌸'];

interface Effect {
  label: string;
  tone: 'boost' | 'guard' | 'hit' | 'attack' | 'fall' | 'done';
  left: number; // 남은 초 (0이면 표시 안 함)
  total: number;
}
// 지속 효과 하나만 고른다: 추락 > 피격 > 공격 발동 > 방어 > 가속 > 접지
export function effectOf(c: Car, time: number): Effect | null {
  if (c.finish) return { label: '완주', tone: 'done', left: 0, total: 1 };
  if (c.falling) return { label: '추락', tone: 'fall', left: 0, total: 1 };
  if (time - c.returned < 1.5) return { label: '코스 복귀', tone: 'fall', left: 0, total: 1 };
  if (c.slow > time)
    return {
      label: time - c.struck < 2.2 && c.struckBy ? '감속 · ' + c.struckBy : '감속 중',
      tone: 'hit',
      left: c.slow - time,
      total: 2.2,
    };
  if (c.pullUntil > time) return { label: "자석 추격", tone: "boost", left: 0, total: 1 };
  if (time - c.used < 1.6)
    return { label: (c.aim ? '공격 ▸ ' + c.aim : '발동') + '', tone: 'attack', left: 0, total: 1 };
  if (c.shield > time) return { label: '방어 중', tone: 'guard', left: c.shield - time, total: 4 };
  if (c.boost > time) return { label: '가속 중', tone: 'boost', left: c.boost - time, total: 2.7 };
  if (c.grip > time) return { label: '접지 강화', tone: 'guard', left: c.grip - time, total: 4 };
  return null;
}

// 순위 한 줄 오른쪽: 아이템 칸 + 효과 칸.
// 표시값만 뽑아 memo 컴포넌트에 넘겨, 화면에 보이는 값이 바뀔 때만 DOM 을 건드린다.
export function Status({ c, time }: { c: Car; time: number }) {
  const fresh = time - c.pickup < 6 && c.reward;
  const casting = time - c.used < 1.6;
  const effect = effectOf(c, time);
  return (
    <StatusChips
      slot={fresh ? 'i' + c.pickup : casting ? 's' + c.used : 'none'}
      pop={time - c.pickup < 0.9}
      icon={casting ? SKILL_ICONS[c.id] : fresh ? itemIcon(c.reward) : '—'}
      hint={casting ? powers[c.id] : fresh ? c.reward : '아이템 없음'}
      tone={effect?.tone ?? ''}
      text={effect ? (casting && effect.tone === 'attack' ? powers[c.id] + (c.aim ? ' ▸ ' + c.aim : '') : effect.label) : ''}
      secs={effect && effect.left > 0 ? Math.ceil(effect.left) : 0}
      bar={effect && effect.left > 0 ? Math.round(Math.min(1, effect.left / effect.total) * 20) / 20 : 0}
    />
  );
}
const StatusChips = memo(function StatusChips(p: {
  slot: string;
  pop: boolean;
  icon: string;
  hint: string;
  tone: string;
  text: string;
  secs: number;
  bar: number;
}) {
  return (
    <span className="kg-status">
      <em className={'kg-item' + (p.icon !== '—' ? ' kg-has' : '') + (p.pop ? ' kg-pop' : '')} key={p.slot} title={p.hint}>
        {p.icon}
      </em>
      {p.tone && (
        <i className={'kg-fx kg-' + p.tone}>
          {p.text}
          {p.secs > 0 && (
            <>
              <b>{p.secs}s</b>
              <u style={{ transform: `scaleX(${p.bar})` }} />
            </>
          )}
        </i>
      )}
    </span>
  );
});

// 바퀴 연출: 「n LAP 완료!」 → 마지막 바퀴면 「FINAL LAP」
export function LapBanner({ text, final, stamp }: { text: string; final: boolean; stamp: number }) {
  if (!text) return null;
  return (
    <div className={'kg-lap' + (final ? ' kg-final' : '')} key={stamp} aria-live="polite">
      <strong>{text}</strong>
    </div>
  );
}

export function SoundPanel({ close }: { close: () => void }) {
  const [s, set] = useState<KartSoundSettings>(kartSound.settings);
  useEffect(() => {
    const off = kartSound.subscribe(set);
    return () => {
      off();
    };
  }, []);
  const row = (label: string, key: 'bgm' | 'sfx') => (
    <label>
      {label}
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(s[key] * 100)}
        onChange={(e) => kartSound.set({ [key]: +e.target.value / 100 })}
        onPointerUp={() => key === 'sfx' && kartSound.cue('item')}
      />
      <b>{Math.round(s[key] * 100)}</b>
    </label>
  );
  return (
    <div className="kg-sound" role="dialog" aria-label="카트 사운드 설정">
      <h3>카트 사운드</h3>
      {row('배경음악', 'bgm')}
      {row('효과음', 'sfx')}
      <label>
        음소거
        <input type="checkbox" checked={s.muted} onChange={(e) => kartSound.set({ muted: e.target.checked })} />
      </label>
      <small>카트 레이싱에만 적용되며 다른 게임 설정은 바뀌지 않습니다.</small>
      <button onClick={close}>닫기</button>
    </div>
  );
}
