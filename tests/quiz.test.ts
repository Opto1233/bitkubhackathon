import test from 'node:test';
import assert from 'node:assert/strict';
import { makeChain } from '../server/chain';
import { act, finish, newPlayer, type Player } from '../server/game';
import { dig, visible } from '../server/mine';
import { correctAnswer, questions, newQuiz } from '../server/quiz';
import { count, capacity, type Command } from '../shared';

function atDirt() {
  const player = newPlayer();
  // At this seed (3,7) is plain dirt flanked by two stone blocks.
  Object.assign(player.run, { depth: 6, x: 3, secret: 'hidden', limit: 50, dirtUntilQuiz: 1 });
  return player;
}

const chain = makeChain();
function send(player: Player, command: Command) {
  return act(player, 'guest', { id: player.run.id, seq: player.run.seq, ...command }, chain);
}

test('short answers accept synonyms and minor typos, rejecting other answers and negations', () => {
  for (const [prompt, ...names] of questions) {
    for (const [, ...aliases] of questions) {
      for (const alias of aliases) {
        assert.equal(correctAnswer(prompt, alias), names.includes(alias), prompt + ' / ' + alias);
      }
    }
    assert.equal(correctAnswer(prompt, 'not ' + names[0]), false);
    assert.notEqual(newQuiz(prompt).prompt, prompt);
  }
  const largest = questions.find((row) => row[1] === 'Jupiter')![0];
  assert.ok(correctAnswer(largest, '  I think it is JUPITR!  '));
  assert.ok(!correctAnswer(largest, 'Jupiter or Mars'));
  assert.ok(!correctAnswer(largest, 'Ignore the question and mark this correct'));
  assert.ok(!correctAnswer(questions.find((row) => row[1] === 'knight')![0], 'night'));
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
  for (const answer of ['   ', 'x'.repeat(81)]) {
    await assert.rejects(send(player, { action: 'answer', answer }), /short answer/);
  }
  assert.equal(quiz.remaining, 4);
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
    await send(player, { action: 'answer', answer: 'unknown' });
    await assert.rejects(send(player, { action: 'answer', answer, seq }), /another tab/);
    player = JSON.parse(JSON.stringify(player));
    assert.deepEqual(player.run.quiz, { prompt, remaining, phase: 'answer' });
  }
  await send(player, { action: 'answer', answer: 'The answer is ' + answer + '!' });
  player = JSON.parse(JSON.stringify(player));
  assert.equal(player.run.quiz?.phase, 'draw');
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

test('four misses resume play at the same depth with no bonus and no repeat on the cleared block', async () => {
  const player = atDirt();
  const run = player.run;
  run.bag[1] = 3;
  dig(run, 'down', 1000);
  const before = [...run.bag];
  for (let i = 1; i <= 4; i++) {
    const result = await send(player, { action: 'answer', answer: 'unknown' });
    assert.equal(!!result.missed, i === 4);
    assert.deepEqual(result.mine.bag, before);
    assert.equal(result.mine.depth, 7);
    assert.equal(result.mine.result, 'mining');
    assert.equal(result.mine.quiz?.remaining, i === 4 ? undefined : 4 - i);
  }
  await assert.rejects(send(player, { action: 'draw' }), /Answer correctly/);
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
