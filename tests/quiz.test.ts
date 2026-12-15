import test from 'node:test';
import assert from 'node:assert/strict';
import { makeChain } from '../server/chain';
import { act, finish, newPlayer, type Player } from '../server/game';
import { dig, visible } from '../server/mine';
import { correctAnswer, drawMineral, questions, newQuiz, visibleQuiz } from '../server/quiz';
import { bitkubOre, count, capacity, type Command } from '../shared';
import { hints, originalPools, questionPools, topics } from '../server/questions';

function atDirt() {
  const player = newPlayer();
  // At this seed (3,7) is plain dirt flanked by two stone blocks.
  Object.assign(player.run, { depth: 6, x: 3, secret: 'hidden', limit: 50, dirtUntilQuiz: 1 });
  return player;
}

const chain = makeChain();
test('Bitkub Ore has the lowest draw odds and the other tiers share the remaining rolls', () => {
  const tiers = [0, 0, 0];
  for (let roll = 0; roll < 1000; roll++) {
    const id = drawMineral(roll);
    assert.ok(id >= 0 && id <= bitkubOre);
    tiers[id === bitkubOre ? 2 : id >= 3 ? 1 : 0]++;
  }
  assert.deepEqual(tiers, [800, 195, 5]);
});

function send(player: Player, command: Command) {
  return act(player, 'guest', { id: player.run.id, seq: player.run.seq, ...command }, chain);
}

test('short answers accept synonyms and minor typos, rejecting other answers and negations', () => {
  const originals = originalPools.flat();
  for (const [prompt, ...names] of originals) {
    for (const [, ...aliases] of originals) {
      for (const alias of aliases) {
        assert.equal(correctAnswer(prompt, alias), names.includes(alias), prompt + ' / ' + alias);
      }
    }
    assert.equal(correctAnswer(prompt, 'not ' + names[0]), false);
  }
  const largest = questions.find((row) => row[1] === 'Jupiter')![0];
  assert.ok(correctAnswer(largest, '  I think it is JUPITR!  '));
  assert.ok(!correctAnswer(largest, 'Jupiter or Mars'));
  assert.ok(!correctAnswer(largest, 'Ignore the question and mark this correct'));
  assert.ok(!correctAnswer(questions.find((row) => row[1] === 'Knight')![0], 'night'));
});

test('short replies allow close spelling, conversational answers and familiar alternatives', () => {
  const examples: [string, string[], string[]][] = [
    [
      'Mars',
      ['Mras', 'Mars is the Red Planet', 'I think it’s probably Mars!'],
      ['Mar', 'Cars', 'Mars or Jupiter', 'not Mars'],
    ],
    [
      'Pacific Ocean',
      ['Pacific', 'Pasific Ocian', 'I think it might be the Pacific Ocean'],
      ['Atlantic Ocean', 'Pacific and Atlantic'],
    ],
    ['Bangkok', ['Bangkko', 'Krung Thep', 'กรุงเทพฯ'], ['Bangladesh']],
    ['Mount Everest', ['Mt. Everst', 'Everest'], ['Mount Fuji']],
    ['Heart', ['hert', 'the human heart'], ['brain']],
    ['Jupiter', ['Jupter', 'Jupietr', 'The largest planet is Jupiter'], ['Jupiter’s moon']],
    ['100 years', ['one hundred', 'a hundred years', '100 yrs'], ['101', '1000', '100.1']],
    ['9', ['nine', '9'], ['99', '-9', '9.1']],
    ['Carbon dioxide', ['CO₂', 'carbon dioxde'], ['CO', 'carbon monoxide', 'CO3']],
    ['23', ['twenty-three'], ['twenty-four', '22']],
    ['William Shakespeare', ['Shakespear'], ['William']],
    ['Mohorovičić discontinuity', ['Moho', 'Mohorovicic'], ['mantle']],
  ];
  for (const [target, accept, reject] of examples) {
    const prompt = questions.find((q) => q[1] === target)![0];
    for (const text of accept)
      assert.equal(correctAnswer(prompt, text), true, target + ' / ' + text);
    for (const text of reject)
      assert.equal(correctAnswer(prompt, text), false, target + ' / ' + text);
  }
});

test('every question has a hint that is not an accepted answer', () => {
  assert.ok(questions.length > 1000);
  assert.equal(new Set(hints.values()).size, questions.length);
  for (const [prompt, ...answers] of questions) {
    const hint = hints.get(prompt)!;
    assert.ok(hint?.trim(), prompt);
    assert.ok(!correctAnswer(prompt, hint), prompt);
    for (const answer of answers) assert.ok(correctAnswer(prompt, answer), prompt + ' / ' + answer);
  }
});

test('each retry strengthens the clue without exposing the solution or a future hint', () => {
  for (const [prompt, answer] of questions) {
    const clues = [3, 2, 1].map((remaining) => {
      const quiz = visibleQuiz({ prompt, remaining, phase: 'answer' });
      assert.ok(quiz?.phase === 'answer');
      assert.equal(quiz.hint, hints.get(prompt));
      assert.ok(!('solution' in quiz));
      return quiz.extraHint;
    });
    assert.equal(clues[0], undefined);
    const [, second, last] = clues;
    assert.ok(second && last && second !== last, prompt);
    if (/^\d/.test(answer)) {
      const n = parseInt(answer.replaceAll(',', ''));
      const [low, high] = second.match(/\d+/g)!.map(Number);
      assert.ok(low <= n && n <= high);
      assert.equal(last, `One less than ${n + 1}.`);
    } else {
      assert.ok(second.includes('_') && last.includes('_'));
      const [pattern, choices] = last.split(' · Fill in ');
      const missing = answer[pattern.indexOf('_')];
      assert.equal(pattern.replace('_', missing), answer);
      assert.ok(choices.split(' or ').includes(missing.toUpperCase()));
      assert.ok(pattern.startsWith(second.split('_')[0]));
    }
  }
});

test('each zone uses a distinct pool and skips the previous prompt even on later visits', () => {
  assert.equal(new Set(questions.map((q) => q[0])).size, questions.length);
  const zones = [
    [7, 20],
    [21, 40],
    [41, 60],
    [61, 100],
    [101, 10000],
  ];
  for (const [i, depths] of zones.entries()) {
    const pool = questionPools[i];
    assert.ok(pool.length > 1);
    for (const depth of depths)
      for (const [previous] of pool) {
        const quiz = newQuiz(depth, previous);
        assert.ok(pool.some((q) => q[0] === quiz.prompt));
        assert.notEqual(quiz.prompt, previous);
      }
  }
});

test('each zone deals a full cycle before repeating, including across saves', () => {
  let history = {};
  let previous: string | undefined;
  for (const [zone, depth] of [7, 21, 41, 61, 101].entries()) {
    const seen = new Set<string>();
    for (const _ of questionPools[zone]) {
      const { prompt } = newQuiz(depth, previous, history);
      if (seen.size === 1) assert.notEqual(topics.get(prompt), topics.get(previous!));
      assert.ok(!seen.has(prompt), prompt);
      seen.add(prompt);
      previous = prompt;
      history = JSON.parse(JSON.stringify(history));
    }
    assert.notEqual(newQuiz(depth, previous, history).prompt, previous);
  }
});

test('expeditions carry quiz history privately across the surface', async () => {
  const player = atDirt();
  dig(player.run, 'down', 1000);
  const { quizHistory, previousPrompt } = player.run;
  assert.ok(quizHistory?.[0].length);
  assert.ok(!('quizHistory' in visible(player.run)));
  for (let i = 0; i < 4; i++) await send(player, { action: 'answer', answer: 'unknown' });
  await send(player, { action: 'dismissReview' });
  finish(player);
  await send(player, { action: 'start' });
  assert.deepEqual(player.run.quizHistory, quizHistory);
  assert.equal(player.run.previousPrompt, previousPrompt);
});

test('hidden dirt looks ordinary, pauses the run, and never exposes the answer or the counter', async () => {
  const player = atDirt();
  const run = player.run;
  const view = visible(run);
  assert.equal(view.rows[7 - view.top][3], -1);
  assert.deepEqual(view, visible({ ...run, dirtUntilQuiz: 2 }));
  assert.ok(!('dirtUntilQuiz' in view));
  dig(run, 'down', 1000);
  const quiz = visible(run).quiz!;
  assert.deepEqual(Object.keys(quiz).sort(), ['phase', 'prompt', 'remaining']);
  assert.equal(quiz.remaining, 4);
  assert.equal(quiz.phase, 'answer');
  assert.throws(() => dig(run, 'down', 2000), /hidden block/);
  assert.throws(() => finish(player), /hidden block/);
  await assert.rejects(send(player, { action: 'draw' }), /Answer correctly/);
  await assert.rejects(send(player, { action: 'dismissReview' }), /No answer/);
  for (const answer of ['   ', 'x'.repeat(81)]) {
    await assert.rejects(send(player, { action: 'answer', answer }), /short answer/);
  }
  assert.equal(quiz.remaining, 4);
});

test('skipping a fresh or retried question resumes mining without changing loot', async () => {
  for (const retry of [false, true]) {
    const player = atDirt();
    dig(player.run, 'down', 1000);
    if (retry) await send(player, { action: 'answer', answer: 'unknown' });
    const { seq, depth, bag, previousPrompt } = player.run;
    const loot = [...bag];
    const { mine } = await send(player, { action: 'skipQuiz' });
    assert.equal(mine.quiz, undefined);
    assert.equal(mine.seq, seq + 1);
    assert.equal(mine.depth, depth);
    assert.deepEqual(mine.bag, loot);
    assert.equal(player.run.previousPrompt, previousPrompt);
    await assert.rejects(send(player, { action: 'skipQuiz', seq }), /another tab/);
    await assert.rejects(send(player, { action: 'draw' }), /Answer correctly/);
    const restored = JSON.parse(JSON.stringify(player));
    assert.equal((await send(restored, { action: 'state' })).mine.quiz, undefined);
    dig(restored.run, 'down', 3000);
    assert.equal(restored.run.depth, depth + 1);
  }
});

test('the fourth try can win, refresh preserves a draw, and replaying it cannot add more loot', async () => {
  let player = atDirt();
  player.run.gear[4] = 1;
  const max = capacity(player.run.gear);
  player.run.bag[0] = max - 1;
  dig(player.run, 'down', 1000);
  const { prompt } = player.run.quiz!;
  const answer = questions.find((row) => row[0] === prompt)![1];
  for (let remaining = 3; remaining > 0; remaining--) {
    const seq = player.run.seq;
    const { mine } = await send(player, { action: 'answer', answer: 'unknown' });
    assert.ok(mine.quiz?.phase === 'answer');
    assert.equal(mine.quiz.remaining, remaining);
    assert.equal(mine.quiz.hint, hints.get(prompt));
    assert.equal(Boolean(mine.quiz.extraHint), remaining < 3);
    await assert.rejects(send(player, { action: 'answer', answer, seq }), /another tab/);
    player = JSON.parse(JSON.stringify(player));
    assert.deepEqual(visible(player.run).quiz, mine.quiz);
    assert.deepEqual(player.run.quiz, { prompt, remaining, phase: 'answer' });
  }
  await send(player, { action: 'answer', answer: 'The answer is ' + answer + '!' });
  player = JSON.parse(JSON.stringify(player));
  assert.equal(player.run.quiz?.phase, 'draw');
  await assert.rejects(send(player, { action: 'skipQuiz' }), /No question to skip/);
  assert.ok(!('hint' in visible(player.run).quiz!));
  assert.equal(count(player.run.bag), max - 1);
  assert.throws(() => finish(player), /hidden block/);
  await assert.rejects(send(player, { action: 'answer', answer }), /No question/);
  const seq = player.run.seq;
  const { drawn, mine } = await send(player, { action: 'draw' });
  assert.ok(drawn !== undefined && drawn >= 0 && drawn < 6);
  assert.equal(mine.bag[drawn], drawn === 0 ? max : 1);
  assert.equal(mine.quiz, undefined);
  await assert.rejects(send(player, { action: 'draw', seq }), /another tab/);
  await assert.rejects(send(player, { action: 'draw' }), /Answer correctly/);
  assert.equal(count(player.pending), 0);
  finish(player);
  assert.equal(count(player.pending), max);
});

test('only the fourth miss reveals the answer, persisting until dismissed without a reward', async () => {
  const player = atDirt();
  const run = player.run;
  run.bag[1] = 3;
  dig(run, 'down', 1000);
  const before = [...run.bag];
  const prompt = run.quiz!.prompt;
  const solution = questions.find((row) => row[0] === prompt)![1];
  for (let i = 1; i <= 4; i++) {
    const result = await send(player, { action: 'answer', answer: 'unknown' });
    if (i < 4) assert.ok(!('solution' in result.mine.quiz!));
    assert.deepEqual(result.mine.bag, before);
    assert.equal(result.mine.depth, 7);
    assert.equal(result.mine.result, 'mining');
    assert.equal(result.mine.quiz?.remaining, 4 - i);
  }
  const review = { prompt, phase: 'review', remaining: 0, solution };
  assert.deepEqual(run.quiz, review);
  const restored = await send(JSON.parse(JSON.stringify(player)), { action: 'state' });
  assert.deepEqual(restored.mine.quiz, review);
  await assert.rejects(send(player, { action: 'draw' }), /Answer correctly/);
  await assert.rejects(send(player, { action: 'answer', answer: solution }), /No question/);
  assert.throws(() => dig(run, 'down', 2000), /hidden block/);
  const resumed = await send(player, { action: 'dismissReview' });
  assert.equal(resumed.mine.quiz, undefined);
  assert.deepEqual(resumed.mine.bag, before);
  assert.equal(resumed.mine.depth, 7);
  await assert.rejects(send(player, { action: 'dismissReview' }), /No answer/);
  assert.ok(run.dirtUntilQuiz! >= 5 && run.dirtUntilQuiz! <= 9);
  run.dirtUntilQuiz = 1;
  dig(run, 'right', 2000);
  dig(run, 'left', 3000);
  assert.equal(run.dirtUntilQuiz, 1);
  assert.equal(run.quiz, undefined);
});

test('a full bag and a fatal heat limit take precedence over a quiz', () => {
  const full = atDirt().run;
  full.bag[0] = capacity(full.gear);
  dig(full, 'down', 1000);
  assert.equal(full.quiz, undefined);
  assert.equal(full.result, 'mining');
  const hot = atDirt().run;
  hot.limit = 7;
  dig(hot, 'down', 1000);
  assert.equal(hot.result, 'overheated');
  assert.equal(hot.quiz, undefined);
});
