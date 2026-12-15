// vite-node scripts/race-audit.ts <players> <games> <seed offset> [mixed|guests|members]
import { guests, registerGuest } from '../src/game/guests';
import { CHARACTERS } from '../src/game/characters';
import { Race } from '../src/game/sim/race';
import { buildResults } from '../src/game/result';
import { Rng } from '../src/game/rng';
const [players = '10', games = '1000', offset = '0', mode = 'mixed'] = process.argv.slice(2);
const n = Number(players),
  total = Number(games);
guests.forEach((g) => registerGuest(g, g.name));
const all = [...CHARACTERS, ...guests];
const counts = all.map((c) => ({ id: c.id, n: 0, w: 0, skills: 0, ults: 0 }));
const events: Record<string, number> = {};
const add = (key: string, v = 1) => {
  events[key] = (events[key] ?? 0) + v;
};
if (
  !Number.isInteger(n) ||
  n < 2 ||
  n > 20 ||
  !Number.isInteger(total) ||
  total < 1 ||
  !['members', 'mixed', 'guests'].includes(mode) ||
  (mode === 'members' && n > 10)
)
  throw Error('invalid field');
for (let i = 0; i < total; i++) {
  const seed = Math.imul(i + Number(offset), 2654435761) >>> 0;
  const rng = new Rng(seed ^ 0x39a5ee4);
  function sample(start: number, size: number, take: number) {
    const pool = Array.from({ length: size }, (_, j) => start + j);
    return Array.from({ length: take }, () => pool.splice(rng.int(pool.length), 1)[0]);
  }
  const m = mode === 'members' ? n : mode === 'guests' ? 0 : Math.floor((n + (i % 2)) / 2);
  const lineup = [
    ...(m === 10 ? CHARACTERS.map((_, j) => j) : sample(0, 10, m)),
    ...sample(10, 20, n - m),
  ];
  const race = new Race(
    lineup.map((j) => all[j].id),
    seed,
  ).runToEnd();
  const rows = buildResults(race),
    winners = rows.filter((r) => r.rank === 1);
  if (rows.length !== n || race.forcedEnd || rows.some((r) => !Number.isFinite(r.timeMs)))
    throw Error('failed seed ' + seed);
  const outcome = race.reversed ? 'reverse' : String(race.finishLine);
  const trick=race.events.find(e=>e.type==='kkuro')?.trick;
  if(trick)add('kkuro_'+trick);
  add(outcome);
  const hits = new Set(
    race.events.filter((e) => e.type === 'kkuroHit' && e.label !== 'blocked').map((e) => e.target),
  );
  add('affected', hits.size);
  for (const row of rows) {
    const a = counts[lineup[row.index]];
    a.n++;
    a.skills += row.stats.skillUses;
    a.ults += Number(row.stats.ultUsed);
    if (row.rank === 1) {
      const share = 1 / winners.length;
      a.w += share;
      if(trick)add('kkuro_'+trick+'_'+(all[lineup[row.index]].profile??row.id),share);
      if (hits.has(row.index)) add('winnerAffected', share);
      if (row.index < m) add('memberWins', share);
      add(outcome + '_' + (all[lineup[row.index]].profile ?? row.id), share);
    }
  }
}
console.log(JSON.stringify({ players: n, total, mode, events, counts }));
