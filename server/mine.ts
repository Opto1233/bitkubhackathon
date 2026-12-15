import { randomBytes, randomUUID, randomInt, createHmac } from 'node:crypto';
import {
  type Dir, type Mine, width, capacity, count, emptyBag, region, bitkubOre, bitkubHeatBonus,
} from '../shared.js';

import { newQuiz, visibleQuiz, type QuizHistory } from './quiz.js';

export class RuleError extends Error {}
export function requireRule(value: unknown, message: string): asserts value {
  if (!value) throw new RuleError(message);
}
export type Run = Omit<Mine, 'rows' | 'top' | 'delay'> & {
  secret: string;
  limit: number;
  cleared: number[];
  last: number;
  dirtUntilQuiz?: number;
  previousPrompt?: string;
  quizHistory?: QuizHistory;
};
// With no suit, the first 30 m are safe and the median overheat depth is 60 m.
export function heatLimit(suitLevel: number, roll: number) {
  const depth = 30 + 36 * Math.sqrt(-Math.log(roll));
  return Math.ceil(depth * (1 + 0.35 * suitLevel));
}
export function expedition(gear: number[] = [0, 0, 0, 0, 0]): Run {
  const roll = (randomBytes(6).readUIntBE(0, 6) + 0.5) / 2 ** 48;
  return {
    id: randomUUID(),
    secret: randomBytes(16).toString('hex'),
    seq: 0,
    x: Math.floor(width / 2),
    depth: 0,
    gear,
    limit: heatLimit(gear[1], roll),
    cleared: [],
    bag: emptyBag(),
    last: 0,
    result: 'mining',
  };
}
// Each layer has a distinct mixture. Horizontal seams give players a reason to turn.
const seams = [
  [0, 0, 0, 1, 1],
  [0, 1, 1, 2, 2, 2],
  [1, 2, 2, 3, 3],
  [2, 3, 3, 4, 4],
  [3, 3, 4, 4, 4],
];
function layer(run: Run, y: number) {
  const data = createHmac('sha256', run.secret).update(String(y)).digest();
  const zone = region(y),
    choices = seams[zone];
  const abyssBonus = Math.max(0, Math.floor((y - 100) / 50));
  const row: number[] = [];
  for (let x = 0; x < width; x++) {
    const roll = data[x];
    let value =
      roll < 105 + zone * 10 + Math.min(25, abyssBonus * 3) ? choices[roll % choices.length] : -1;
    if (zone >= 2 && roll >= 256 - 2 * (zone - 1) - Math.min(12, abyssBonus))
      value = 6 + ((x + data[22]) % 3);
    // Each column gets two extra, independent bits from unused bytes of the row digest.
    // A zero byte plus two zero bits is 1/1024. In the Abyss only one zero bit is needed.
    if (zone >= 2 && roll === 0) {
      const bits = (data[23 + Math.floor(x / 4)] >> (2 * (x % 4))) & 3;
      if (bits < (zone === 4 ? 2 : 1)) value = bitkubOre;
    }
    // Only ordinary minerals spread sideways. A legendary find is a single block.
    if (x > 0 && roll >= 155 && roll < 193 && row[x - 1] >= 0 && row[x - 1] < bitkubOre)
      value = row[x - 1];
    if (y === 1 && x === 8) value = 1;
    if (y === 2 && x === 8) value = 0;
    if (y === 3 && x === 8) value = 1;
    if (y >= 4 && y <= 6 && x === 8) value = 0;
    // Place the surveyed seam ahead of the miner. Never replace rarer deposits.
    if (run.vein?.depth === y && Math.abs(x - run.vein.x) <= 1 && value < 2) value = 2;
    row.push(run.cleared.includes(y * width + x) ? -2 : value);
  }
  return row;
}
function delay(run: Run) {
  const hardness = 1 + Math.min(1.2, run.depth / 125);
  return Math.round((305 * hardness) / (1 + run.gear[0] * 0.36));
}
export function visible(run: Run): Mine {
  const { id, x, seq, depth, bag, gear, result } = run;
  const top = Math.max(1, depth - 8);
  const rows = Array.from({ length: depth + (gear[3] ? 15 : 10) - top + 1 }, (_, i) =>
    layer(run, top + i),
  );
  return {
    id,
    x,
    seq,
    depth,
    bag,
    gear,
    result,
    vein: run.vein,
    shield: run.shield,
    quiz: visibleQuiz(run.quiz),
    top,
    rows,
    delay: Math.max(0, run.last - Date.now()),
  };
}
export function collect(run: Run, item: number) {
  run.bag[item]++;
  if (item === bitkubOre) run.limit += bitkubHeatBonus;
}
export function dig(run: Run, dir: Dir, now: number) {
  requireRule(run.result === 'mining', 'This run has ended.');
  requireRule(!run.quiz, 'Finish the hidden block first.');
  requireRule(['left', 'right', 'down'].includes(dir), 'Select an adjacent block.');
  requireRule(now >= run.last - 20, 'Your pickaxe is still swinging.');
  const x = run.x + (dir === 'left' ? -1 : dir === 'right' ? 1 : 0);
  const depth = run.depth + (dir === 'down' ? 1 : 0);
  requireRule(x >= 0 && x < width, 'Edge of the shaft. Try digging down.');
  const row = depth ? layer(run, depth) : [];
  const item = row[x] ?? -2;
  requireRule(
    count(run.bag) < capacity(run.gear) || item < 0,
    'Backpack full. Return to secure your haul.',
  );
  run.x = x;
  run.depth = depth;
  run.seq++;
  if (depth >= run.limit) {
    run.result = 'overheated';
    return;
  }
  run.last = now + (item === -2 ? 125 : delay(run));
  if (item !== -2) {
    run.cleared.push(depth * width + x);
    if (item >= 0) collect(run, item);
    // Only newly broken plain dirt counts. Keep the six-block starter route predictable.
    if (item === -1 && depth > 6 && count(run.bag) < capacity(run.gear)) {
      run.dirtUntilQuiz ??= randomInt(1, 4);
      if (--run.dirtUntilQuiz === 0) {
        run.quiz = newQuiz(depth, run.previousPrompt, (run.quizHistory ??= {}));
        run.previousPrompt = run.quiz.prompt;
        run.dirtUntilQuiz = randomInt(5, 10);
      }
    }
    // Reserve the last slot for the draw. A failed quiz block gives no materials.
    if (run.gear[4] && !run.quiz) {
      for (const adj of [x - 1, x + 1]) {
        if (row[adj] >= 0 && count(run.bag) < capacity(run.gear)) {
          collect(run, row[adj]);
          run.cleared.push(depth * width + adj);
        }
      }
    }
  }
  run.cleared = run.cleared.filter((cell) => cell >= (depth - 8) * width);
}
