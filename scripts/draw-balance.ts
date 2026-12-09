import { CHARACTERS } from '../src/game/characters';
import { drawOne } from '../src/draw/lot';

const draws = 1_000_000;
const counts = new Map(CHARACTERS.map(({ id }) => [id, 0]));
for (let index = 0; index < draws; index++) {
  const { id } = drawOne(CHARACTERS);
  counts.set(id, counts.get(id)! + 1);
}

console.log(`First place across ${draws.toLocaleString()} draws`);
for (const { id, name } of CHARACTERS) {
  const count = counts.get(id)!;
  const percent = count * 100 / draws;
  console.log(`${name}: ${count} (${percent.toFixed(4)}%)`);
  if (percent < 9.5 || percent > 10.3) process.exitCode = 1;
}
