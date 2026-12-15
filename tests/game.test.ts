import test from 'node:test';
import assert from 'node:assert/strict';
import { newPlayer, act, finish } from '../server/game';
import { visible, dig, expedition, heatLimit } from '../server/mine';
import { makeChain } from '../server/chain';
import { count, emptyBag } from '../shared';

test('only public terrain reaches the browser and reloading preserves the run', async () => {
  const player = newPlayer();
  const chain = makeChain();
  const state = await act(player, 'one', { action: 'state' }, chain);
  assert.ok(!('secret' in state.mine) && !('limit' in state.mine));
  assert.deepEqual(visible(JSON.parse(JSON.stringify(player.run))), state.mine);
  const first = await act(
    player,
    'one',
    { action: 'dig', dir: 'down', id: state.mine.id, seq: 0 },
    chain,
  );
  assert.equal(count(first.mine.bag), 1);
  await assert.rejects(
    act(player, 'one', { action: 'dig', dir: 'down', id: state.mine.id, seq: 0 }, chain),
    /another tab/,
  );
  await act(player, 'one', { action: 'return', id: state.mine.id, seq: 1 }, chain);
  assert.throws(() => finish(player));
  assert.equal(count(player.pending), 1);
});
test('new expeditions protect the first 30 m and suits extend the hidden cutoff', () => {
  // The largest possible roll produces the shallowest cutoff.
  const earliest = heatLimit(0, 1 - 2 ** -49);
  assert.equal(earliest, 31);
  assert.equal(heatLimit(0, 0.5), 60);
  assert.equal(heatLimit(1, 0.5), 81);
  assert.ok(heatLimit(0, 0.1) > 60);

  const run = expedition();
  run.limit = earliest;
  run.dirtUntilQuiz = 32;
  for (let depth = 1; depth <= 30; depth++) dig(run, 'down', depth * 1000);
  assert.equal(run.result, 'mining');
  dig(run, 'down', 31000);
  assert.equal(run.result, 'overheated');
});
test('death at the secret limit preserves earlier secured loot', async () => {
  const player = newPlayer();
  player.pending[0] = 7;
  const run = player.run;
  run.limit = 3;
  dig(run, 'down', 1000);
  dig(run, 'down', 2000);
  assert.equal(run.result, 'mining');
  dig(run, 'down', 3000);
  assert.equal(run.result, 'overheated');
  assert.equal(count(run.bag), 2);
  assert.throws(() => finish(player));
  const next = await act(player, 'two', { action: 'start', seq: run.seq, id: run.id }, makeChain());
  assert.equal(count(next.pending), 7);
  assert.equal(count(next.mine.bag), 0);
  assert.equal(next.mine.depth, 0);
  assert.notEqual(run.id, next.mine.id);
});
test('digging past 1000 m keeps a bounded window, cleared cells cannot be farmed', () => {
  const run = expedition([0, 120, 100, 0, 0]);
  run.limit = 1200;
  dig(run, 'down', 1000);
  dig(run, 'right', 2000);
  const loot = count(run.bag);
  dig(run, 'left', 3000);
  dig(run, 'right', 4000);
  assert.equal(count(run.bag), loot);
  // This test isolates terrain generation, leaving quiz resolution to the quiz tests.
  run.dirtUntilQuiz = 1101;
  for (let i = 1; i < 1100; i++) dig(run, 'down', 5000 + i * 1200);
  assert.equal(run.depth, 1100);
  assert.ok(run.cleared.length < 20);
  const view = visible(run);
  assert.equal(view.rows.length, 19);
  assert.equal(view.rows[run.depth - view.top][run.x], -2);
});
test('a forged pickaxe shortens time between swings and a full backpack does not eat ore', () => {
  const base = expedition(),
    faster = expedition([1, 0, 0, 0, 0]);
  dig(base, 'down', 200);
  dig(faster, 'down', 200);
  assert.ok(faster.last < base.last);
  base.bag = emptyBag();
  base.bag[1] = 90;
  assert.throws(() => dig(base, 'down', 1000), /full/);
  assert.equal(base.depth, 1);
});
