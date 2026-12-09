export function drawOne<T>(remaining: readonly T[], nextWord: () => number = randomWord): T {
  if (!remaining.length) throw new RangeError('No remaining participants');
  const space = 0x100000000;
  const limit = space - space % remaining.length;
  let word: number;
  do word = nextWord(); while (word >= limit);
  return remaining[word % remaining.length];
}

const wordBuffer = new Uint32Array(1);
function randomWord(): number {
  return crypto.getRandomValues(wordBuffer)[0];
}
