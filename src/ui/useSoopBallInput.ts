import { useMemo, type Dispatch, type SetStateAction } from 'react';
import { buildEntries, type EntryLine } from '../pinball/entries';
import { isValidSoopName, type SoopEntries } from '../pinball/soopEntries';

export interface SoopInputProps {
  soopEntries: SoopEntries;
  setSoopEntries: Dispatch<SetStateAction<SoopEntries>>;
  onSoopSlot: (node: HTMLDivElement | null) => void;
  onManualCount: (count: number) => void;
}

export function useSoopBallInput(members: { lines: EntryLine[]; errors: string[] },
  text: string, onText: (text: string) => void, soopEntries: SoopEntries,
  setSoopEntries: SoopInputProps['setSoopEntries'], minBalls = 2) {
  const collected = useMemo(() => Object.values(soopEntries.participants).filter(row => row.count > 0), [soopEntries.participants]);
  const parsed = useMemo(() => {
    const named = collected.map(row => ({ name: row.name.trim(), count: row.count }));
    const errors = named.some(row => !isValidSoopName(row.name))
      ? [...members.errors, 'SOOP 수집 참가자의 공 이름을 확인해 주세요'] : members.errors;
    return buildEntries([...members.lines, ...named], text, errors, minBalls);
  }, [members, collected, text, minBalls]);
  const manualBalls = parsed.total - collected.reduce((sum, row) => sum + row.count, 0);
  const collectedText = useMemo(() => collected.map(({ name, count }) => `${name.trim()}*${count}`).join('\n'), [collected]);
  const separator = text && collectedText ? '\n' : '';
  const visibleText = text + separator + collectedText;

  function editNames(next: string) {
    if (!collectedText) {
      onText(next);
    } else if (next.endsWith(separator + collectedText)) {
      onText(next.slice(0, -(separator.length + collectedText.length)));
    } else {
      // Editing collected rows in the text box takes ownership of them as manual entries.
      onText(next);
      setSoopEntries(current => {
        const participants = { ...current.participants };
        for (const row of collected) {
          const latest = participants[row.id];
          if (!latest) continue;
          const remaining = latest.count - row.count;
          if (remaining > 0) participants[row.id] = { ...latest, count: remaining };
          else delete participants[row.id];
        }
        return { ...current, participants };
      });
    }
  }

  return { parsed, manualBalls, visibleText, editNames };
}
