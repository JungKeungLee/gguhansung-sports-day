import { trickList, type TrickHit } from '../kkuro';
import { Rng } from '../rng';
// 랜덤 이벤트: 결승선 이동, 꾸로의 괴롭힘, 관중 응원
import type { Race } from './race';
import { addEffect, isDebuffImmune, registerHit } from './runner';

export function tickRandomEvents(race: Race): void {
  const { cfg, rng } = race;
  const dt = cfg.dt;
  const active = race.finishedCount ? race.runners.filter((r) => !r.finished) : race.runners;
  if (!active.length) return;
  let leaderPos = -Infinity;
  for (const r of active) leaderPos = Math.max(leaderPos, r.pos);

  // 결승선 이벤트: 반전 세계도 같은 추첨에 포함되므로 70/120/130/150m와 중복 발동하지 않는다.
  const plan = race.finishPlan;
  if (
    !race.reversed &&
    plan.to === -1 &&
    !plan.cancelled &&
    !race.finishMoved &&
    race.finishedCount === 0 &&
    leaderPos >= plan.at
  ) {
    // 발동 시 선두 50~70m, 전원 20m 이상 진행. 여건이 안 되면 70m까지 기다린 뒤 취소.
    if (
      active.every((r) => r.pos >= cfg.reverseWorld.minRunnerPos) &&
      leaderPos <= cfg.reverseWorld.maxLeaderPos
    )
      race.reverseWorld();
    else if (leaderPos > cfg.reverseWorld.maxLeaderPos) plan.cancelled = true;
  }
  if (
    !race.finishMoved &&
    !plan.cancelled &&
    plan.to !== -1 &&
    plan.to !== race.finishLine &&
    race.finishedCount === 0 &&
    leaderPos >= plan.at
  ) {
    const shorten = plan.to < race.finishLine;
    // 단축 안전 처리: 선두가 새 결승선에 너무 가까우면(또는 넘었으면) 실행하지 않음 → 기본 거리로 진행
    if (shorten && leaderPos > plan.to - cfg.finishMove.shortenSafety) plan.cancelled = true;
    else if (!shorten && leaderPos >= race.finishLine - 5) plan.cancelled = true;
    else {
      const from = race.finishLine;
      race.finishLine = Math.min(cfg.maxFinish, plan.to);
      race.finishMoved = true;
      race.emit({ type: 'finishMove', from, to: race.finishLine });
    }
  }

  // 꾸로의 괴롭힘: 경기당 정확히 1회, 선두가 사전 결정된 지점 도달 시 (결승선 이벤트와 독립)
  if (!race.kkuroPlan.done && leaderPos >= race.kkuroPlan.at) {
    race.kkuroPlan.done = true;
    kkuroHarass(race, active);
  }

  // 관중 응원: 최하위 1명 가속
  const ch = cfg.cheer;
  if (
    race.cheerCount < ch.maxPerRace &&
    active.length >= 2 &&
    leaderPos >= ch.minLeaderPos &&
    rng.chance(ch.chancePerSecond, dt)
  ) {
    const last = active.reduce((a, b) => (b.pos < a.pos ? b : a));
    race.cheerCount++;
    addEffect(last, race.t, 'speed', ch.boost, ch.dur, 'cheer');
    race.emit({ type: 'cheer', actor: last.index });
  }
}

// One draw per race. Sample without replacement before checking immunity.
function kkuroHarass(race: Race, active: Race['runners']): void {
  const { cfg, rng, t } = race;
  const k = cfg.kkuro;
  const [lo, hi] = k.targets[race.runners.length] ?? [1, 1];
  const pool = [...active];
  const count = Math.min(pool.length, lo + rng.int(hi - lo + 1));
  for (let i = 0; i < count; i++) {
    const j = i + rng.int(pool.length - i);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const targets = pool.slice(0, count);
  const available = targets.filter((r) => !isDebuffImmune(r, t));
  // Keep the event draw separate from the simulation's random sequence.
  const random = new Rng(race.seed ^ 0x51ee9db);
  const pair = available.flatMap((a, i) =>
    available
      .slice(i + 1)
      .filter((b) => Math.abs(b.pos - a.pos) > 0.05 && Math.abs(b.pos - a.pos) <= 5)
      .map((b) => [a, b] as const),
  );
  const options = trickList.filter((key) => key !== 'swap' || pair.length > 0);
  const trick = random.pick(options);
  const exchange = new Map<number, { partner: number; to: number }>();
  if (trick === 'swap') {
    const [a, b] = random.pick(pair);
    exchange.set(a.index, { partner: b.index, to: b.pos });
    exchange.set(b.index, { partner: a.index, to: a.pos });
  }
  const center = Math.max(0, Math.min(...available.map((r) => r.pos)) - 1.5);
  let blocked = 0;
  for (const r of targets) {
    const slow = rng.next() < k.slowChance;
    const target = r.index;
    if (!available.includes(r)) {
      r.stats.blocked++;
      blocked++;
      race.emit({ type: 'kkuroHit', trick, target, label: 'blocked' });
      continue;
    }
    const from = r.pos;
    const partner = exchange.get(target);
    let label: TrickHit;
    if (partner) {
      label = 'exchange';
      r.pos = r.prevPos = partner.to;
    } else if (trick === 'clock') {
      label = 'freeze';
      r.frozenUntil = t + 0.55;
    } else if (trick === 'quake' || (trick === 'swap' && slow)) {
      label = 'slow';
      addEffect(r, t, 'speed', -k.slow, k.slowDur, 'kkuro', { fromOpponent: true });
    } else {
      label = trick === 'vortex' ? 'pull' : trick === 'ufo' ? 'lift' : 'push';
      r.pos = r.prevPos = label === 'pull' ? Math.max(center, from - 4) : Math.max(0, from - k.push);
    }
    r.stats.debuffed++;
    registerHit(r, t, 'opponent', cfg);
    race.emit({
      type: 'kkuroHit',
      trick,
      target,
      label,
      partner: partner?.partner,
      from,
      to: r.pos,
      value: label === 'slow' ? k.slow : label === 'freeze' ? 0.55 : undefined,
    });
  }
  race.emit({ type: 'kkuro', trick, value: count, label: String(blocked) });
}
