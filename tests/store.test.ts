import assert from 'node:assert/strict';
import { test } from 'node:test';
import pg from 'pg';
import { createPgConfig } from '@electric-sql/pglite/node-postgres';
import { postgresStore } from '../server/store';
import { act } from '../server/game';
import { makeChain } from '../server/chain';
import type { Command } from '../shared';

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
});
