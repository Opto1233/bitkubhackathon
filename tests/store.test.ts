import assert from 'node:assert/strict';
import { test } from 'node:test';
import pg from 'pg';
import { createPgConfig } from '@electric-sql/pglite/node-postgres';
import { postgresStore } from '../server/store';
import { act } from '../server/game';
import { makeChain } from '../server/chain';
import { count, type Command } from '../shared';
import { newQuiz, questions } from '../server/quiz';

test('Postgres persists and serializes a mining session, even after a rejected move', async (t) => {
  const pool = new pg.Pool({ ...createPgConfig('memory://'), max: 1, idleTimeoutMillis: 0 });
  t.after(() => pool.end());
  const persist = postgresStore(pool);
  const chain = makeChain();
  const send = (cmd: Command) => persist('guest', (player) => act(player, 'guest', cmd, chain));
  const { mine } = await send({ action: 'state' });
  const step: Command = { action: 'dig', id: mine.id, seq: mine.seq, dir: 'down' };
  const responses = await Promise.allSettled([send(step), send(step)]);
  assert.equal(responses.filter((x) => x.status === 'fulfilled').length, 1);
  const { mine: restored } = await send({ action: 'state' });
  assert.equal(restored.id, mine.id);
  assert.equal(restored.depth, 1);
  assert.equal(restored.bag[1], 1);

  const quiz = newQuiz(7);
  await persist('guest', (player) => {
    player.run.quiz = quiz;
    return act(player, 'guest', { action: 'state' }, chain);
  });
  const answer = questions.find(([prompt]) => prompt === quiz.prompt)![1];
  const earned = await send({ action: 'answer', id: mine.id, seq: restored.seq, answer });
  assert.equal(earned.mine.quiz?.phase, 'draw');
  const draw: Command = { action: 'draw', id: mine.id, seq: earned.mine.seq };
  const draws = await Promise.allSettled([send(draw), send(draw)]);
  assert.equal(draws.filter((result) => result.status === 'fulfilled').length, 1);
  const saved = await send({ action: 'state' });
  assert.equal(saved.mine.quiz, undefined);
  assert.equal(count(saved.mine.bag), 2);
});
