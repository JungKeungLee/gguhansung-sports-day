import { CHARACTERS } from '../game/characters';
import type { CharId } from '../game/types';
import { parseLines } from './entries';
import type { MemberPick } from './memberEntries';
import type { SoopEntries } from './soopEntries';

type Source = { kind: 'member'; id: CharId } | { kind: 'soop'; id: string; name: string } | { kind: 'text'; index: number };
export type Sources = Map<string, Source>;

// Match useSoopBallInput's order once. New chat entries must not shift an active game's IDs.
export function captureSources(balls: {id:string}[], picks: MemberPick, entries: SoopEntries, text: string) {
  const sources: Sources = new Map();
  function add(source: Source, count: number) {
    for (let i=0; i<count; i++) sources.set(balls[sources.size].id, source);
  }
  for (const {id} of CHARACTERS) {
    const pick = picks[id];
    if (pick?.on) add({kind:'member', id}, Number(pick.count));
  }
  for (const row of Object.values(entries.participants)) {
    if (row.count > 0) add({kind:'soop', id:row.id, name:row.name}, row.count);
  }
  parseLines(text).lines.forEach(({count}, index) => add({kind:'text', index}, count));
  return sources;
}

export function adjustCollected(entries: SoopEntries, source: Source, delta: -1 | 1) {
  if (source.kind !== 'soop') return entries;
  const row = entries.participants[source.id];
  if (!row || row.name !== source.name || row.count + delta < 0) return entries;
  return {...entries, participants:{...entries.participants, [row.id]:{...row, count:row.count + delta}}};
}

export function removeBall(sources: Sources, id: string, picks: MemberPick, text: string, entries: SoopEntries) {
  const source = sources.get(id);
  if (!source) return null;
  const next = new Map(sources);
  next.delete(id);
  if (source.kind === 'soop') {
    if (adjustCollected(entries, source, -1) === entries) return null;
  } else if (source.kind === 'member') {
    const count = Number(picks[source.id]?.count) - 1;
    picks = {...picks, [source.id]:{on: count > 0, count: String(count || 1)}};
  } else {
    const parts = text.split(/(\r?\n|,)/);
    const positions = parts.flatMap((part,i) => i%2 === 0 && part.trim() ? [i] : []);
    const pos = positions[source.index];
    const line = parseLines(parts[pos]).lines[0];
    if (line.count > 1) parts[pos] = line.name + '*' + (line.count - 1);
    else {
      parts.splice(pos === 0 ? 0 : pos - 1, 2);
      for (const [key, row] of next) {
        if (row.kind === 'text' && row.index > source.index) next.set(key, {...row, index:row.index-1});
      }
    }
    text = parts.join('');
  }
  return {sources:next, source, picks, text};
}
